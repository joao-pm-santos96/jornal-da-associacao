import "server-only";
import { sql } from "./db";
import type { MapPoint } from "./map-points";

export async function listMapPoints(): Promise<MapPoint[]> {
  return (await sql`
    SELECT id, kind, name, description, lat, lng, status, since::text AS since FROM map_points
    ORDER BY array_position(ARRAY['sede', 'territorio', 'viatura'], kind), since NULLS LAST, name
  `) as MapPoint[];
}
