// app/[tenant]/inventory/historial/page.tsx
"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, RefreshCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useTenant } from "@/components/tenant-context";
import { InventoryShell } from "@/components/inventory/inventory-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getInventoryHistory, inventoryDate, inventoryLocation, sortInventories, type InventoryItem } from "@/lib/inventory-api";

export default function HistorialInventariosPage() {
  const tenantId = useTenant();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError("");
    try {
      const res = await getInventoryHistory(tenantId);
      setItems(sortInventories(res.items || []));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error cargando historial");
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <InventoryShell tenantId={tenantId} title="Historial de inventarios">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/${tenantId}/inventory`} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50"><ArrowLeft className="h-4 w-4" /> Regresar al dashboard</Link>
        <button disabled={loading} onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"><RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Actualizar</button>
      </div>
      <Card><CardHeader><CardTitle>Inventarios cerrados</CardTitle><p className="mt-1 text-sm text-neutral-500">Incluye cierres completos e incompletos, conforme a la decisión tomada en la handheld.</p></CardHeader>
        <CardContent>
          {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : loading ? <p className="text-sm text-neutral-500">Cargando historial...</p> : items.length === 0 ? <p className="text-sm text-neutral-500">No hay inventarios cerrados.</p> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[750px] text-sm"><thead><tr className="border-b text-left text-neutral-500"><th className="py-3 pr-3">Inventario</th><th className="py-3 pr-3">Ubicación / campo</th><th className="py-3 pr-3">Resultado</th><th className="py-3 pr-3">Progreso</th><th className="py-3 pr-3">Cerrado el</th><th className="py-3 pr-3">Responsable</th><th className="py-3">Detalle</th></tr></thead>
              <tbody>{items.map((item) => (
                <tr key={item.id} className="border-b last:border-b-0 hover:bg-neutral-50">
                  <td className="py-4 pr-3 font-semibold">{item.name}</td>
                  <td className="py-4 pr-3">{inventoryLocation(item)}</td>
                  <td className="py-4 pr-3">{item.result === "complete" ? <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">Completo</span> : item.result === "incomplete" ? <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-yellow-700">Incompleto</span> : <span className="text-neutral-500">Sin clasificar</span>}</td>
                  <td className="py-4 pr-3">{item.progressText || `${item.foundTotal || 0}/${item.expectedTotal || 0}`}</td>
                  <td className="py-4 pr-3">{inventoryDate(item.closedAtIso || item.closedAt || item.updatedAt || item.createdAtIso || item.createdAt)}</td>
                  <td className="py-4 pr-3">{item.closedBy?.email || item.createdBy?.email || "-"}</td>
                  <td className="py-4"><Link href={`/${tenantId}/inventory/detalle/${encodeURIComponent(item.id)}`} className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline">Ver <ArrowRight className="h-4 w-4" /></Link></td>
                </tr>
              ))}</tbody></table></div>
          )}
        </CardContent>
      </Card>
    </InventoryShell>
  );
}
