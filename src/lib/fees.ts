import "server-only";
import { sql } from "./db";

export const FEE_MAX_MULTIPLIER = 3;

export function feeMax(weeklyFee: number): number {
  return weeklyFee * FEE_MAX_MULTIPLIER;
}

export async function memberFees(): Promise<Map<number, number>> {
  const rows = (await sql`SELECT user_id, fee FROM member_fees`) as { user_id: number; fee: number }[];
  return new Map(rows.map((r) => [r.user_id, r.fee]));
}

export async function feeOf(userId: number, weeklyFee: number): Promise<number> {
  const [row] = (await sql`SELECT fee FROM member_fees WHERE user_id = ${userId}`) as { fee: number }[];
  return row?.fee ?? weeklyFee;
}
