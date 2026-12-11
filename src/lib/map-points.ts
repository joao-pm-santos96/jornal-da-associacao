export const POINT_KINDS = {
  sede: { emoji: "🏛️", label: "Sede" },
  territorio: { emoji: "🚩", label: "Território" },
  viatura: { emoji: "🚗", label: "Viatura" },
} as const;

export type PointKind = keyof typeof POINT_KINDS;

export const VEHICLE_STATUS = {
  operacional: { emoji: "🟢", label: "Operacional" },
  em_missao: { emoji: "🟡", label: "Em missão" },
  oficina: { emoji: "🔧", label: "Na oficina" },
  abatida: { emoji: "⚫", label: "Abatida" },
} as const;

export type VehicleStatus = keyof typeof VEHICLE_STATUS;

export type MapPoint = {
  id: number;
  kind: PointKind;
  name: string;
  description: string;
  lat: number;
  lng: number;
  status: VehicleStatus | null;
  since: string | null;
};

export const NAME_MAX = 60;
export const DESCRIPTION_MAX = 280;

export function isPointKind(value: string): value is PointKind {
  return Object.hasOwn(POINT_KINDS, value);
}

export function isVehicleStatus(value: string): value is VehicleStatus {
  return Object.hasOwn(VEHICLE_STATUS, value);
}
