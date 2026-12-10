// app/[tenant]/inventory/abiertos/page.tsx
"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, PlusCircle, RefreshCcw, ScanLine } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useTenant } from "@/components/tenant-context";
import { InventoryShell } from "@/components/inventory/inventory-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOpenInventories, inventoryCount, inventoryLocation, sortInventories, type InventoryItem } from "@/lib/inventory-api";

export default function InventariosAbiertosPage() {
  const tenantId = useTenant();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [readOnly, setReadOnly] = useState(true);
  useEffect(() => { setReadOnly((window.localStorage.getItem("cloudUserRole") || "").toLowerCase() === "view_location"); }, []);

  const refresh = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError("");
    try {
      const res = await getOpenInventories(tenantId);
      // ExpectedTotal puede ser cero en ubicaciones vacias. No ocultarlas.
      setItems(sortInventories(res.items || []));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error cargando inventarios abiertos");
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <InventoryShell tenantId={tenantId} title="Inventarios abiertos">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/${tenantId}/inventory`} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50"><ArrowLeft className="h-4 w-4" /> Regresar al dashboard</Link>
        <div className="flex flex-wrap gap-2">{!readOnly && <Link href={`/${tenantId}/inventory/nuevo`} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"><PlusCircle className="h-4 w-4" /> Nuevo inventario</Link>}<button disabled={loading} onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"><RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Actualizar</button></div>
      </div>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div><CardTitle>Inventarios abiertos</CardTitle><p className="mt-1 text-sm text-neutral-500">Conteos guardados, en proceso o pendientes de cierre desde la handheld.</p></div>
          <div className="rounded-xl bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-700">{items.length} abiertos</div>
        </CardHeader>
        <CardContent>
          {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : loading ? (
            <div className="flex items-center gap-2 text-sm text-neutral-500"><RefreshCcw className="h-4 w-4 animate-spin" /> Cargando inventarios...</div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-14 text-center"><ScanLine className="mb-3 h-10 w-10 text-neutral-300" /><p className="text-sm font-medium text-neutral-700">No hay inventarios abiertos</p><p className="mt-1 text-sm text-neutral-500">Al guardar un inventario sin cerrar desde la handheld, aparecerá aquí.</p></div>
          ) : (
            <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b text-left text-neutral-500"><th className="py-3 pr-3">Inventario</th><th className="py-3 pr-3">Ubicación / campo</th><th className="py-3 pr-3">Esperados</th><th className="py-3 pr-3">Encontrados</th><th className="py-3 pr-3">Faltantes</th><th className="py-3 pr-3">Adicionales</th><th className="py-3 pr-3">Progreso</th><th className="py-3">Detalle</th></tr></thead>
              <tbody>{items.map((item) => {
                const expected = inventoryCount(item.expectedTotal);
                const found = inventoryCount(item.foundTotal);
                const progress = expected > 0 ? Math.min(100, (found / expected) * 100) : 0;
                return (
                  <tr key={item.id} className="border-b last:border-b-0 hover:bg-neutral-50">
                    <td className="py-4 pr-3 font-semibold text-neutral-900">{item.name}</td>
                    <td className="py-4 pr-3">{inventoryLocation(item)}</td>
                    <td className="py-4 pr-3">{expected}</td>
                    <td className="py-4 pr-3 font-medium text-green-700">{found}</td>
                    <td className="py-4 pr-3 font-medium text-red-600">{inventoryCount(item.missingTotal)}</td>
                    <td className="py-4 pr-3">{inventoryCount(item.extraTotal)}</td>
                    <td className="min-w-32 py-4 pr-3"><span className="text-xs">{item.progressText || `${found}/${expected}`}</span><div className="mt-1 h-2 overflow-hidden rounded-full bg-neutral-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${progress}%` }} /></div></td>
                    <td className="py-4"><Link href={`/${tenantId}/inventory/detalle/${encodeURIComponent(item.id)}`} className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700 hover:underline">Ver <ArrowRight className="h-4 w-4" /></Link></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
          <p className="mt-4 text-xs text-neutral-500">Los cambios de ubicación y el cierre se confirman desde la app handheld; esta vista no modifica activos.</p>
        </CardContent>
      </Card>
    </InventoryShell>
  );
}
