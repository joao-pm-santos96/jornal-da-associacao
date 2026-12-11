"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { field, type FormState } from "@/lib/form";
import { holds } from "@/lib/offices";
import { pushToAllExcept } from "@/lib/push";
import { getBalances } from "@/lib/economy";
import { feeMax, memberFees } from "@/lib/fees";
import { RULE_DEFS, RULE_KEYS, defaultRules, formatRule, loadRules, rulesProblem, type RuleKey } from "@/lib/rules";

type Change = { key: RuleKey; from: number; to: number };

function changeLine(c: Change): string {
  return `${RULE_DEFS[c.key].label}: de ${formatRule(c.key, c.from)} para ${formatRule(c.key, c.to)}`;
}

export async function updateRules(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!(await holds("tesoureiro", user.id))) return { error: "Só o Tesoureiro mexe nas regras da economia." };
  const current = await loadRules();
  const changes: Change[] = [];
  for (const key of RULE_KEYS) {
    const raw = field(form, key);
    if (raw === "") continue;
    const value = Number(raw);
    const def = RULE_DEFS[key];
    if (!Number.isInteger(value) || value < def.min || value > def.max) {
      return { error: `${def.label}: tem de ser um número inteiro entre ${formatRule(key, def.min)} e ${formatRule(key, def.max)}.` };
    }
    if (value !== current[key]) changes.push({ key, from: current[key], to: value });
  }
  if (changes.length === 0) return { error: "Não mudaste nenhum valor." };
  const problem = rulesProblem({ ...current, ...Object.fromEntries(changes.map((c) => [c.key, c.to])) });
  if (problem) return { error: problem };
  const reason = field(form, "reason");
  if (reason.length > 1000) return { error: "A justificação tem no máximo 1000 caracteres." };

  const title =
    changes.length === 1
      ? `${RULE_DEFS[changes[0].key].label}: ${formatRule(changes[0].key, changes[0].to)}`
      : `${changes.length} alterações às regras da economia`;
  const body = [changes.map((c) => `• ${changeLine(c)}`).join("\n"), reason].filter(Boolean).join("\n\n");

  await sql.transaction([
    sql`
      INSERT INTO economy_rules (key, value, updated_by)
      SELECT k, v, ${user.id} FROM unnest(${changes.map((c) => c.key)}::text[], ${changes.map((c) => c.to)}::int[]) AS t(k, v)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()
    `,
    sql`INSERT INTO decrees (author_id, title, body, office) VALUES (${user.id}, ${title}, ${body}, 'tesoureiro')`,
  ]);
  after(() => pushToAllExcept(user.id, { title: "💰 Despacho do Tesoureiro", body: title, url: "/decretos" }));
  revalidatePath("/", "layout");
  return { ok: `Despacho publicado. ${changes.length === 1 ? "A alteração está" : `As ${changes.length} alterações estão`} em vigor a partir de agora.` };
}

export async function resetRules(): Promise<FormState> {
  const user = await requireUser();
  if (!user.is_admin) return { error: "Sem permissões." };
  const current = await loadRules();
  const defaults = defaultRules();
  const changes: Change[] = RULE_KEYS.filter((k) => current[k] !== defaults[k]).map((k) => ({ key: k, from: current[k], to: defaults[k] }));
  if (changes.length === 0) return { error: "Os valores já são os de origem." };
  const title = "Valores da economia repostos";
  const body = `A administração repôs os valores de origem.\n\n${changes.map((c) => `• ${changeLine(c)}`).join("\n")}`;
  await sql.transaction([
    sql`DELETE FROM economy_rules`,
    sql`INSERT INTO decrees (author_id, title, body, office) VALUES (${user.id}, ${title}, ${body}, 'admin')`,
  ]);
  after(() => pushToAllExcept(user.id, { title: "🛠️ Intervenção da Administração", body: title, url: "/decretos" }));
  revalidatePath("/", "layout");
  return { ok: `Repostos ${changes.length} ${changes.length === 1 ? "valor" : "valores"}. Saiu um despacho em /decretos.` };
}

type FeeChange = { user_id: number; name: string; from: number; to: number | null };

export async function setMemberFees(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!(await holds("tesoureiro", user.id))) return { error: "Só o Tesoureiro fixa as cotas." };
  const [rules, current, members] = await Promise.all([loadRules(), memberFees(), getBalances()]);
  const max = feeMax(rules.weeklyFee);
  const changes: FeeChange[] = [];
  for (const m of members) {
    const raw = field(form, `fee_${m.user_id}`);
    const before = current.get(m.user_id) ?? null;
    let next: number | null = null;
    if (raw !== "") {
      const value = Number(raw);
      if (value !== before && (!Number.isInteger(value) || value < 0 || value > max)) {
        return { error: `${m.name}: a cota tem de ser um número inteiro entre 0 e ${max} ☕ (o triplo da cota base).` };
      }
      next = value === rules.weeklyFee ? null : value;
    }
    if (next !== before) changes.push({ user_id: m.user_id, name: m.name, from: before ?? rules.weeklyFee, to: next });
  }
  if (changes.length === 0) return { error: "Não mudaste nenhuma cota." };
  const reason = field(form, "reason");
  if (reason.length > 1000) return { error: "A justificação tem no máximo 1000 caracteres." };

  const amount = (c: FeeChange) => c.to ?? rules.weeklyFee;
  const line = (c: FeeChange) =>
    `${c.name}: de ${c.from} ☕ para ${amount(c)} ☕${c.to === null ? " (volta à cota base)" : ""}`;
  const title = changes.length === 1 ? `Cota de ${changes[0].name}: ${amount(changes[0])} ☕ por semana` : `${changes.length} cotas individuais alteradas`;
  const body = [changes.map((c) => `• ${line(c)}`).join("\n"), reason].filter(Boolean).join("\n\n");
  const set = changes.filter((c) => c.to !== null);
  const cleared = changes.filter((c) => c.to === null).map((c) => c.user_id);

  await sql.transaction([
    sql`
      INSERT INTO member_fees (user_id, fee, set_by)
      SELECT u, f, ${user.id} FROM unnest(${set.map((c) => c.user_id)}::int[], ${set.map((c) => c.to ?? 0)}::int[]) AS t(u, f)
      ON CONFLICT (user_id) DO UPDATE SET fee = EXCLUDED.fee, set_by = EXCLUDED.set_by, updated_at = now()
    `,
    sql`DELETE FROM member_fees WHERE user_id = ANY(${cleared}::int[])`,
    sql`INSERT INTO decrees (author_id, title, body, office) VALUES (${user.id}, ${title}, ${body}, 'tesoureiro')`,
  ]);
  after(() => pushToAllExcept(user.id, { title: "💰 Despacho do Tesoureiro", body: title, url: "/decretos" }));
  revalidatePath("/", "layout");
  return { ok: `Despacho publicado. ${changes.length === 1 ? "A nova cota conta" : "As novas cotas contam"} a partir da próxima segunda-feira.` };
}
