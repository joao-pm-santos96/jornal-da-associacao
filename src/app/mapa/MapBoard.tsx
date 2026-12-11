"use client";

import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, LayerGroup, LeafletMouseEvent } from "leaflet";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { DESCRIPTION_MAX, NAME_MAX, POINT_KINDS, VEHICLE_STATUS, type MapPoint, type PointKind, type VehicleStatus } from "@/lib/map-points";
import type { FormState } from "@/lib/form";
import { deletePoint, savePoint, setVehicleStatus } from "./actions";

const PORTUGAL: [number, number] = [39.6, -8.0];
const input = "border-2 border-ink bg-white p-1.5";

type Draft = { id: number; kind: PointKind; name: string; description: string; lat: string; lng: string; status: VehicleStatus; since: string };

const EMPTY: Draft = { id: 0, kind: "territorio", name: "", description: "", lat: "", lng: "", status: "operacional", since: "" };

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function pinEmoji(p: MapPoint): string {
  return p.kind === "viatura" && p.status ? `${POINT_KINDS.viatura.emoji}${VEHICLE_STATUS[p.status].emoji}` : POINT_KINDS[p.kind].emoji;
}

function popup(p: MapPoint): string {
  const status = p.kind === "viatura" && p.status ? `<br>${VEHICLE_STATUS[p.status].emoji} ${VEHICLE_STATUS[p.status].label}` : "";
  const since = p.since ? `<br><small>${p.kind === "territorio" ? "Conquistado" : "Desde"} ${p.since.split("-").reverse().join("/")}</small>` : "";
  const description = p.description ? `<br>${escape(p.description)}` : "";
  return `<strong>${POINT_KINDS[p.kind].emoji} ${escape(p.name)}</strong>${status}${description}${since}`;
}

export function MapBoard({ points, canEdit }: { points: MapPoint[]; canEdit: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !container.current || map.current) return;
      const m = L.map(container.current, { scrollWheelZoom: false }).setView(PORTUGAL, 6);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      map.current = m;
      layer.current = L.layerGroup().addTo(m);
      setReady(true);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !canEdit) return;
    const onClick = (e: LeafletMouseEvent) => setDraft((d) => ({ ...d, lat: e.latlng.lat.toFixed(5), lng: e.latlng.lng.toFixed(5) }));
    m.on("click", onClick);
    return () => {
      m.off("click", onClick);
    };
  }, [canEdit, ready]);

  useEffect(() => {
    if (!ready) return;
    void import("leaflet").then((L) => {
      const m = map.current;
      const group = layer.current;
      if (!m || !group) return;
      group.clearLayers();
      for (const p of points) {
        const sede = p.kind === "sede";
        const icon = L.divIcon({
          html: `<span class="flex h-full w-full items-center justify-center rounded-full border-2 border-ink ${sede ? "bg-flash text-xl" : "bg-paper text-base"} shadow-[2px_2px_0_#141414]">${pinEmoji(p)}</span>`,
          className: "",
          iconSize: sede ? [40, 40] : [32, 32],
          iconAnchor: sede ? [20, 20] : [16, 16],
        });
        L.marker([p.lat, p.lng], { icon, title: p.name, zIndexOffset: sede ? 1000 : 0 }).bindPopup(popup(p)).addTo(group);
      }
      if (points.length > 0) m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 13 });
    });
  }, [points, ready]);

  useEffect(() => {
    if (!ready || !draft.lat || !draft.lng) return;
    const lat = Number(draft.lat);
    const lng = Number(draft.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    let marker: { remove(): void } | null = null;
    void import("leaflet").then((L) => {
      if (!map.current) return;
      marker = L.circleMarker([lat, lng], { radius: 10, color: "#d62828", weight: 3, fill: false }).addTo(map.current);
    });
    return () => marker?.remove();
  }, [draft.lat, draft.lng, ready]);

  function edit(p: MapPoint) {
    setDraft({
      id: p.id,
      kind: p.kind,
      name: p.name,
      description: p.description,
      lat: String(p.lat),
      lng: String(p.lng),
      status: p.status ?? "operacional",
      since: p.since ?? "",
    });
    map.current?.setView([p.lat, p.lng], Math.max(map.current.getZoom(), 12));
    container.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function focus(p: MapPoint) {
    map.current?.setView([p.lat, p.lng], Math.max(map.current.getZoom(), 12));
    container.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const groups = (["sede", "territorio", "viatura"] as const).map((kind) => ({ kind, items: points.filter((p) => p.kind === kind) }));

  return (
    <div className="space-y-6">
      <div className="[&_.leaflet-tile-pane]:[filter:grayscale(1)_sepia(0.45)_contrast(1.1)_brightness(1.03)]">
        <div ref={container} className="relative z-0 h-[60vh] min-h-80 border-4 border-ink bg-paper shadow-[6px_6px_0_#141414]" />
      </div>
      {canEdit && <p className="text-xs text-muted">Toca no mapa para marcar o sítio do ponto que estás a criar ou a editar.</p>}

      {canEdit && <PointForm key={draft.id} draft={draft} setDraft={setDraft} />}

      {groups.map(({ kind, items }) => (
        <section key={kind}>
          <h2 className="border-b-2 border-ink pb-1 font-display text-2xl font-black">
            {POINT_KINDS[kind].emoji} {kind === "sede" ? "Sede" : kind === "territorio" ? `Territórios (${items.length})` : `Frota (${items.length})`}
          </h2>
          {items.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              {kind === "sede" ? "A associação ainda não tem sede no mapa." : kind === "territorio" ? "Ainda nenhuma conquista." : "Ainda nenhuma viatura."}
            </p>
          ) : (
            <ul className="divide-y divide-rule">
              {items.map((p) => (
                <PointRow key={p.id} point={p} canEdit={canEdit} onFocus={() => focus(p)} onEdit={() => edit(p)} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function PointRow({ point: p, canEdit, onFocus, onEdit }: { point: MapPoint; canEdit: boolean; onFocus: () => void; onEdit: () => void }) {
  const [pending, start] = useTransition();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <button type="button" onClick={onFocus} className="min-w-0 flex-1 text-left">
        <strong className="underline decoration-rule underline-offset-2 hover:text-scoop">{p.name}</strong>
        {p.kind === "viatura" && p.status && (
          <span className="ml-2 border-2 border-ink px-1.5 py-0.5 text-[10px] font-black uppercase">
            {VEHICLE_STATUS[p.status].emoji} {VEHICLE_STATUS[p.status].label}
          </span>
        )}
        {p.description && <span className="block text-muted">{p.description}</span>}
        {p.since && (
          <span className="block text-xs text-muted">
            {p.kind === "territorio" ? "Conquistado a" : "Desde"} {p.since.split("-").reverse().join("/")}
          </span>
        )}
      </button>
      {canEdit && (
        <span className="flex flex-wrap items-center gap-2">
          {p.kind === "viatura" && (
            <select
              aria-label={`Estado de ${p.name}`}
              defaultValue={p.status ?? "operacional"}
              disabled={pending}
              onChange={(e) => {
                const value = e.target.value;
                start(() => setVehicleStatus(p.id, value));
              }}
              className="border-2 border-ink bg-white p-1 text-xs font-bold"
            >
              {Object.entries(VEHICLE_STATUS).map(([key, s]) => (
                <option key={key} value={key}>{s.emoji} {s.label}</option>
              ))}
            </select>
          )}
          <button type="button" onClick={onEdit} className="border-2 border-ink px-2 py-1 text-xs font-bold uppercase hover:bg-ink hover:text-white">
            Editar
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (confirm(`Tirar «${p.name}» do mapa?`)) start(() => deletePoint(p.id));
            }}
            className="border-2 border-scoop px-2 py-1 text-xs font-bold uppercase text-scoop hover:bg-scoop hover:text-white disabled:opacity-50"
          >
            Tirar
          </button>
        </span>
      )}
    </li>
  );
}

function PointForm({ draft, setDraft }: { draft: Draft; setDraft: (update: (d: Draft) => Draft) => void }) {
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const result = await savePoint(prev, form);
    if (result.ok && !draft.id) setDraft(() => EMPTY);
    return result;
  }, {});
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  return (
    <form action={action} className="space-y-3 border-2 border-ink bg-white p-4">
      <h2 className="font-display text-2xl font-black">{draft.id ? `✏️ Editar ${draft.name}` : "➕ Novo ponto no mapa"}</h2>
      {state.error && <p className="border-2 border-scoop bg-white p-2 text-sm font-semibold text-scoop">{state.error}</p>}
      {state.ok && <p className="border-2 border-ink bg-flash p-2 text-sm font-semibold">{state.ok}</p>}
      <input type="hidden" name="id" value={draft.id} />
      <div className="flex flex-wrap gap-2">
        <label className="text-xs font-semibold">
          Tipo
          <select name="kind" value={draft.kind} onChange={(e) => set("kind", e.target.value as PointKind)} className={`${input} block`}>
            {Object.entries(POINT_KINDS).map(([key, k]) => (
              <option key={key} value={key}>{k.emoji} {k.label}</option>
            ))}
          </select>
        </label>
        <label className="min-w-48 flex-1 text-xs font-semibold">
          Nome
          <input name="name" required minLength={2} maxLength={NAME_MAX} value={draft.name} onChange={(e) => set("name", e.target.value)}
            placeholder={draft.kind === "viatura" ? "ex.: Carrinha da Tasca" : "ex.: Café Central"} className={`${input} block w-full`} />
        </label>
        {draft.kind === "viatura" && (
          <label className="text-xs font-semibold">
            Estado
            <select name="status" value={draft.status} onChange={(e) => set("status", e.target.value as VehicleStatus)} className={`${input} block`}>
              {Object.entries(VEHICLE_STATUS).map(([key, s]) => (
                <option key={key} value={key}>{s.emoji} {s.label}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label className="block text-xs font-semibold">
        Descrição
        <input name="description" maxLength={DESCRIPTION_MAX} value={draft.description} onChange={(e) => set("description", e.target.value)}
          className={`${input} block w-full`} />
      </label>
      <div className="flex flex-wrap gap-2">
        <label className="text-xs font-semibold">
          Latitude
          <input name="lat" required inputMode="decimal" value={draft.lat} onChange={(e) => set("lat", e.target.value)} className={`${input} block w-32`} />
        </label>
        <label className="text-xs font-semibold">
          Longitude
          <input name="lng" required inputMode="decimal" value={draft.lng} onChange={(e) => set("lng", e.target.value)} className={`${input} block w-32`} />
        </label>
        <label className="text-xs font-semibold">
          {draft.kind === "territorio" ? "Conquistado a" : "Desde"}
          <input name="since" type="date" value={draft.since} onChange={(e) => set("since", e.target.value)} className={`${input} block`} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button disabled={pending} className="bg-ink px-4 py-2 text-sm font-bold uppercase text-white disabled:opacity-50">
          {draft.id ? "Guardar" : "Pôr no mapa"}
        </button>
        {draft.id > 0 && (
          <button type="button" onClick={() => setDraft(() => EMPTY)} className="border-2 border-ink px-4 py-2 text-sm font-bold uppercase">
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
