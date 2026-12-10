// app/[tenant]/inventory/reportes/page.tsx
"use client";

import Link from "next/link";
import { ArrowLeft, FileText, RefreshCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useTenant } from "@/components/tenant-context";
import { InventoryShell } from "@/components/inventory/inventory-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getInventoryHistory, inventoryDate, inventoryLocation, inventoryPdfUrl, sortInventories, type InventoryItem } from "@/lib/inventory-api";

export default function ReportesInventariosPage() {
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
      setError(err instanceof Error ? err.message : "Error cargando reportes");
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <InventoryShell tenantId={tenantId} title="Reportes de inventario">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/${tenantId}/inventory`} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50"><ArrowLeft className="h-4 w-4" /> Regresar al dashboard</Link>
        <button disabled={loading} onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"><RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Actualizar</button>
      </div>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Reportes PDF</CardTitle><p className="mt-1 text-sm text-neutral-500">Reportes asociados a inventarios cerrados. Solo se ofrece descarga cuando la API proporciona un enlace.</p></CardHeader>
        <CardContent>
          {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : loading ? <p className="text-sm text-neutral-500">Cargando reportes...</p> : items.length === 0 ? <p className="text-sm text-neutral-500">No hay inventarios cerrados con posibilidad de reporte.</p> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[690px] text-sm"><thead><tr className="border-b text-left text-neutral-500"><th className="py-3 pr-3">Inventario</th><th className="py-3 pr-3">Ubicación / campo</th><th className="py-3 pr-3">Resultado</th><th className="py-3 pr-3">Fecha de cierre</th><th className="py-3 pr-3">PDF</th></tr></thead>
              <tbody>{items.map((item) => (
                <tr key={item.id} className="border-b last:border-b-0">
                  <td className="py-4 pr-3 font-semibold"><Link className="text-blue-700 hover:underline" href={`/${tenantId}/inventory/detalle/${encodeURIComponent(item.id)}`}>{item.name}</Link></td>
                  <td className="py-4 pr-3">{inventoryLocation(item)}</td>
                  <td className="py-4 pr-3">{item.result === "complete" ? "Completo" : item.result === "incomplete" ? "Incompleto" : "Sin clasificar"}</td>
                  <td className="py-4 pr-3">{inventoryDate(item.closedAtIso || item.closedAt || item.updatedAt || item.createdAt)}</td>
                  <td className="py-4">{inventoryPdfUrl(item) ? (
                    <a href={inventoryPdfUrl(item) || "#"} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-700"><FileText className="h-4 w-4" /> Ver PDF</a>
                  ) : <span className="text-xs text-neutral-500">PDF no disponible</span>}</td>
                </tr>
              ))}</tbody></table></div>
          )}
          <p className="mt-4 text-xs text-neutral-500">Un enlace firmado puede expirar. La API compartida no incluye un endpoint para renovar enlaces expirados. Los PDF anteriores permanecen asociados al inventario, pero el enlace puede dejar de funcionar.</p>
        </CardContent>
      </Card>
    </InventoryShell>
  );
}
