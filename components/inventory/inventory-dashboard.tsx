// components/inventory/inventory-dashboard.tsx
"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  History,
  PlusCircle,
  PackageCheck,
  RefreshCcw,
  ScanLine,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getInventoryDashboardData,
  inventoryCount,
  inventoryDate,
  inventoryLocation,
  type InventoryDashboardTotals,
  type InventoryItem,
} from "@/lib/inventory-api";

const emptyTotals: InventoryDashboardTotals = {
  openTotal: 0,
  closedTotal: 0,
  readsTotal: 0,
  differencesTotal: 0,
  missingTotal: 0,
  extraTotal: 0,
};

function pct(value: number, total: number): number {
  return total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;
}

export function InventoryDashboard({ tenantId }: { tenantId: string }) {
  const base = `/${tenantId}/inventory`;
  const [recentItems, setRecentItems] = useState<InventoryItem[]>([]);
  const [referenceInventory, setReferenceInventory] = useState<InventoryItem | null>(null);
  const [totals, setTotals] = useState<InventoryDashboardTotals>(emptyTotals);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [readOnly, setReadOnly] = useState(true);
  useEffect(() => { setReadOnly((window.localStorage.getItem("cloudUserRole") || "").toLowerCase() === "view_location"); }, []);

  const refresh = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError("");
    try {
      const data = await getInventoryDashboardData(tenantId);
      setRecentItems(data.recentItems);
      setReferenceInventory(data.referenceInventory);
      setTotals(data.totals);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error cargando inventarios");
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const expected = inventoryCount(referenceInventory?.expectedTotal);
  const found = Math.min(expected, inventoryCount(referenceInventory?.foundTotal));
  const missing = Math.min(Math.max(expected - found, 0), inventoryCount(referenceInventory?.missingTotal));
  const extra = inventoryCount(referenceInventory?.extraTotal);
  const foundPct = pct(found, expected);
  const missingPct = pct(missing, expected);

  const donutStyle = useMemo(() => ({
    background: expected > 0
      ? `conic-gradient(#22c55e 0% ${foundPct}%, #ef4444 ${foundPct}% ${Math.min(100, foundPct + missingPct)}%, #e5e7eb ${Math.min(100, foundPct + missingPct)}% 100%)`
      : "#e5e7eb",
  }), [expected, foundPct, missingPct]);

  const stats = [
    { label: "Inventarios abiertos", value: totals.openTotal, help: "Conteos abiertos consultados (máx. 100)", color: "border-t-blue-600" },
    { label: "Lecturas recibidas", value: totals.readsTotal, help: "Lecturas en inventarios abiertos", color: "border-t-green-600" },
    { label: "Diferencias", value: totals.differencesTotal, help: "Faltantes y adicionales en abiertos", color: "border-t-orange-500" },
    { label: "Cerrados", value: totals.closedTotal, help: "Últimos cierres consultados (máx. 100)", color: "border-t-violet-600" },
  ];

  return (
    <div className="px-1 pb-8 md:px-3">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5 shadow-sm">
        <div>
          <Badge variant="secondary">ID App · Inventario físico</Badge>
          <h1 className="mt-3 text-2xl font-bold text-neutral-900">Inventario físico RFID</h1>
          <p className="mt-1 text-sm text-neutral-500">Consulta de conteos por ubicación realizados desde la handheld.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!readOnly && <Link href={`${base}/nuevo`} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"><PlusCircle className="h-4 w-4" /> Nuevo inventario</Link>}
          <button onClick={() => void refresh()} disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50">
            <RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Actualizar
          </button>
        </div>
      </div>

      {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-neutral-500">
          <RefreshCcw className="h-4 w-4 animate-spin" /> Cargando datos de inventarios...
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {stats.map((s) => (
              <Card key={s.label} className={`border-t-4 ${s.color}`}>
                <CardHeader className="pb-2"><CardTitle className="text-sm text-neutral-500">{s.label}</CardTitle></CardHeader>
                <CardContent><div className="text-3xl font-extrabold tabular-nums">{s.value.toLocaleString("es-MX")}</div><p className="mt-1 text-xs text-neutral-500">{s.help}</p></CardContent>
              </Card>
            ))}
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
            <Card>
              <CardHeader>
                <CardTitle>Resumen de un conteo</CardTitle>
                <p className="text-xs text-neutral-500">Se muestra el inventario abierto más reciente; si no hay, el último cerrado. No se mezclan ubicaciones ni fechas.</p>
              </CardHeader>
              <CardContent>
                {!referenceInventory ? (
                  <p className="py-10 text-center text-sm text-neutral-500">Aún no hay inventarios para mostrar.</p>
                ) : (
                  <>
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                      <div><p className="font-semibold">{referenceInventory.name}</p><p className="text-xs text-neutral-500">{inventoryLocation(referenceInventory)}</p></div>
                      <Badge variant="outline">{referenceInventory.status === "open" ? "Abierto" : "Cerrado"}</Badge>
                    </div>
                    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
                      <div className="relative h-40 w-40 shrink-0 rounded-full" style={donutStyle}>
                        <div className="absolute inset-7 flex flex-col items-center justify-center rounded-full bg-white">
                          <p className="text-2xl font-extrabold tabular-nums">{expected}</p>
                          <p className="text-center text-xs text-neutral-500">Esperados</p>
                        </div>
                      </div>
                      <div className="min-w-[165px] space-y-3 text-sm">
                        <div className="flex items-center justify-between gap-3"><span><span className="mr-2 inline-block h-3 w-3 rounded-full bg-green-500" />Encontrados</span><strong>{inventoryCount(referenceInventory.foundTotal)}</strong></div>
                        <div className="flex items-center justify-between gap-3"><span><span className="mr-2 inline-block h-3 w-3 rounded-full bg-red-500" />Faltantes</span><strong>{inventoryCount(referenceInventory.missingTotal)}</strong></div>
                        <div className="flex items-center justify-between gap-3"><span><span className="mr-2 inline-block h-3 w-3 rounded-full bg-violet-600" />Adicionales</span><strong>{extra}</strong></div>
                        <div className="border-t pt-2 text-xs text-neutral-500">Adicionales y lecturas repetidas no se incluyen en el círculo de esperados.</div>
                      </div>
                    </div>
                    <Link href={`${base}/detalle/${encodeURIComponent(referenceInventory.id)}`}
                      className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">Ver detalle <ArrowRight className="h-4 w-4" /></Link>
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Inventarios recientes</CardTitle></CardHeader>
              <CardContent>
                {recentItems.length === 0 ? (
                  <p className="py-8 text-center text-sm text-neutral-500">No hay inventarios recientes.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm"><thead><tr className="border-b text-left text-neutral-500"><th className="py-3 pr-3">Inventario</th><th className="py-3 pr-3">Ubicación / campo</th><th className="py-3 pr-3">Progreso</th><th className="py-3 pr-3">Estado</th></tr></thead>
                      <tbody>{recentItems.map((item) => (
                        <tr key={item.id} className="border-b last:border-b-0">
                          <td className="py-3 pr-3 font-medium"><Link className="text-blue-700 hover:underline" href={`${base}/detalle/${encodeURIComponent(item.id)}`}>{item.name}</Link><p className="mt-1 text-xs font-normal text-neutral-500">{inventoryDate(item.closedAtIso || item.closedAt || item.updatedAt || item.createdAtIso || item.createdAt)}</p></td>
                          <td className="py-3 pr-3">{inventoryLocation(item)}</td>
                          <td className="py-3 pr-3">{item.progressText || `${inventoryCount(item.foundTotal)} / ${inventoryCount(item.expectedTotal)}`}</td>
                          <td className="py-3 pr-3"><span className={`rounded-full px-3 py-1 text-xs font-medium ${item.status === "open" ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>{item.status === "open" ? "Abierto" : "Cerrado"}</span></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
                <Link href={`${base}/historial`} className="mt-5 inline-block text-sm font-semibold text-blue-700 hover:underline">Ver historial →</Link>
              </CardContent>
            </Card>
          </div>

          <Card className="mt-6">
            <CardHeader><CardTitle className="flex items-center gap-2"><ClipboardList className="h-5 w-5" /> Accesos rápidos</CardTitle></CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {[
                ...(!readOnly ? [{ href: `${base}/nuevo`, label: "Nuevo inventario", Icon: PlusCircle }] : []),
                { href: `${base}/abiertos`, label: "Inventarios abiertos", Icon: ScanLine },
                { href: `${base}/historial`, label: "Historial", Icon: History },
                { href: `${base}/reportes`, label: "Reportes PDF", Icon: BarChart3 },
              ].map(({ href, label, Icon }) => (
                <Link href={href} key={href} className="flex items-center justify-between rounded-xl border p-4 transition-colors hover:bg-neutral-50">
                  <span className="flex items-center gap-2 text-sm font-semibold"><Icon className="h-4 w-4" /> {label}</span><PackageCheck className="h-4 w-4 text-neutral-400" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
