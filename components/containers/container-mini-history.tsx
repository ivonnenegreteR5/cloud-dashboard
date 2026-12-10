"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AssetNameAndRfid, useContainerAssetNames } from "./asset-name-and-rfid";

type Movement = Record<string, any>;
function containerId(t: Movement) { return String(t.containerId ?? t.raw?.containerId ?? "").trim(); }
function stamp(t: Movement) {
  const v = t.time ?? t.raw?.time ?? t.createdAt;
  const n = Number(v);
  const d = Number.isFinite(n) && n > 0 ? new Date(n < 1e11 ? n * 1000 : n) : new Date(String(v ?? ""));
  return Number.isNaN(d.getTime()) ? null : d;
}
export function ContainerMiniHistory({ tenantId, selectedId }: { tenantId: string; selectedId: string }) {
  const [rows, setRows] = useState<Movement[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setRows([]); setLoaded(false); setError(""); }, [tenantId, selectedId]);
  async function load() {
    setLoading(true); setError("");
    try {
      const session = localStorage.getItem("cloudSessionToken") || "";
      const idToken = localStorage.getItem("cloudIdToken") || "";
      if (!session || !idToken) throw new Error("Sesión no disponible");
      const response = await fetch("/api/cloud/transactions?limit=5000", { cache: "no-store", headers: { "x-session-token": session, Authorization: `Bearer ${idToken}`, "x-tenant-id": tenantId } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || "No se pudieron consultar movimientos");
      const matches = (Array.isArray(data.transactions) ? data.transactions : []).filter((t: Movement) => containerId(t) === selectedId).sort((a: Movement, b: Movement) => (stamp(b)?.getTime() || 0) - (stamp(a)?.getTime() || 0));
      setRows(matches.slice(0, 5)); setLoaded(true);
    } catch (e: any) { setError(e?.message || "No se pudo consultar el historial"); }
    finally { setLoading(false); }
  }
  const assetNames = useContainerAssetNames(tenantId, rows.map(t => String(t.assetId ?? t.assetCode ?? t.raw?.AssetTag ?? "")));
  return <section className="mt-5 rounded-lg border bg-neutral-50 p-4 space-y-3"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Mini historial del contenedor</h3><Button size="sm" variant="outline" disabled={loading} onClick={load}>{loading ? "Consultando..." : loaded ? "Actualizar" : "Ver movimientos"}</Button></div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {!loaded && !error && <p className="text-sm text-neutral-500">Consulta los últimos movimientos identificados con este contenedor.</p>}
    {loaded && !rows.length && <p className="text-sm text-neutral-500">No se encontraron movimientos de este contenedor entre los registros disponibles.</p>}
    {rows.map((t, i) => <div key={String(t.id ?? t._id ?? i)} className="flex items-center justify-between gap-2 border-t pt-2 text-sm"><div><span className="font-medium">{String(t.mode ?? t.raw?.mode ?? "Movimiento")}</span><div className="mt-1"><AssetNameAndRfid id={String(t.assetId ?? t.assetCode ?? t.raw?.AssetTag ?? "—")} names={assetNames} /></div></div><span className="text-xs text-neutral-500">{stamp(t)?.toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) ?? "Sin fecha"}</span></div>)}
    <p className="text-xs text-amber-700">Vista parcial: solo movimientos que contienen containerId en la respuesta disponible. Para un historial completo hará falta un endpoint paginado por contenedor.</p>
  </section>;
}
