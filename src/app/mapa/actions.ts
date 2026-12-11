"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { field, type FormState } from "@/lib/form";
import { holds } from "@/lib/offices";
import { pushToAllExcept } from "@/lib/push";
import { DESCRIPTION_MAX, NAME_MAX, isPointKind, isVehicleStatus } from "@/lib/map-points";

async function canEditMap(): Promise<{ id: number } | null> {
  const user = await requireUser();
  return user.is_admin || (await holds("presidente", user.id)) ? user : null;
}

export async function savePoint(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await canEditMap();
  if (!user) return { error: "Só o Presidente mexe no mapa de conquista." };
  const id = Number(field(form, "id") || "0");
  const kind = field(form, "kind");
  const name = field(form, "name").replace(/\s+/g, " ").trim();
  const description = field(form, "description").trim();
  const lat = Number(field(form, "lat"));
  const lng = Number(field(form, "lng"));
  const status = field(form, "status");
  const since = field(form, "since");
  if (!isPointKind(kind)) return { error: "Escolhe o tipo de ponto." };
  if (name.length < 2 || name.length > NAME_MAX) return { error: `O nome tem entre 2 e ${NAME_MAX} caracteres.` };
  if (description.length > DESCRIPTION_MAX) return { error: `A descrição tem no máximo ${DESCRIPTION_MAX} caracteres.` };
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { error: "Toca no mapa para escolher o sítio, ou escreve latitude e longitude válidas." };
  }
  if (kind === "viatura" && !isVehicleStatus(status)) return { error: "Escolhe o estado da viatura." };
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) return { error: "A data não é válida." };
  const vehicleStatus = kind === "viatura" ? status : null;
  const date = since || null;

  if (id > 0) {
    const [row] = (await sql`
      UPDATE map_points
      SET kind = ${kind}, name = ${name}, description = ${description}, lat = ${lat}, lng = ${lng},
        status = ${vehicleStatus}, since = ${date}::date, updated_at = now()
      WHERE id = ${id}
        AND (${kind} <> 'sede' OR NOT EXISTS (SELECT 1 FROM map_points WHERE kind = 'sede' AND id <> ${id}))
      RETURNING id
    `) as { id: number }[];
    if (!row) return { error: kind === "sede" ? "Já há uma sede. Muda essa primeiro." : "Esse ponto já não existe." };
    revalidatePath("/mapa");
    return { ok: `${name} atualizado.` };
  }

  const [row] = (await sql`
    INSERT INTO map_points (kind, name, description, lat, lng, status, since, created_by)
    SELECT ${kind}, ${name}, ${description}, ${lat}, ${lng}, ${vehicleStatus}, ${date}::date, ${user.id}
    WHERE ${kind} <> 'sede' OR NOT EXISTS (SELECT 1 FROM map_points WHERE kind = 'sede')
    RETURNING id
  `) as { id: number }[];
  if (!row) return { error: "Já há uma sede. Edita a que existe." };
  const push =
    kind === "territorio"
      ? { title: "🚩 Nova conquista da associação", body: `${name} já é nosso.` }
      : kind === "viatura"
        ? { title: "🚗 Nova viatura na frota", body: `${name} entrou ao serviço.` }
        : { title: "🏛️ A associação tem sede", body: name };
  after(() => pushToAllExcept(user.id, { ...push, url: "/mapa" }));
  revalidatePath("/mapa");
  return { ok: `${name} está no mapa.` };
}

export async function setVehicleStatus(id: number, status: string): Promise<void> {
  if (!(await canEditMap()) || !isVehicleStatus(status)) return;
  await sql`UPDATE map_points SET status = ${status}, updated_at = now() WHERE id = ${id} AND kind = 'viatura'`;
  revalidatePath("/mapa");
}

export async function deletePoint(id: number): Promise<void> {
  if (!(await canEditMap())) return;
  await sql`DELETE FROM map_points WHERE id = ${id}`;
  revalidatePath("/mapa");
}
