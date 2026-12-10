// app/[tenant]/inventory/nuevo/page.tsx
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RefreshCcw, MapPin } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { useTenant } from "@/components/tenant-context";
import { InventoryShell } from "@/components/inventory/inventory-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createInventoryByLocation, getInventoryLocations, type InventoryLocation } from "@/lib/inventory-api";

export default function NuevoInventarioPage() {
  const tenantId = useTenant();
  const router = useRouter();
  const [locations, setLocations] = useState<InventoryLocation[]>([]);
  const [locationId, setLocationId] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [readOnly, setReadOnly] = useState(true);
  useEffect(() => { setReadOnly((window.localStorage.getItem("cloudUserRole") || "").toLowerCase() === "view_location"); }, []);

  const refreshLocations = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true); setError("");
    try { setLocations(await getInventoryLocations(tenantId)); }
    catch (err) { setError(err instanceof Error ? err.message : "No se pudieron cargar las ubicaciones"); }
    finally { setLoading(false); }
  }, [tenantId]);
  useEffect(() => { void refreshLocations(); }, [refreshLocations]);
  const chosen = useMemo(() => locations.find((loc) => loc.id === locationId), [locations, locationId]);
  const selectedName = chosen?.name || locationId;
  const isParent = Boolean(chosen && !chosen.parentId && locations.some((loc) => loc.parentId === chosen.id));

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locationId || busy || readOnly) return;
    setBusy(true); setError("");
    try {
      const result = await createInventoryByLocation(tenantId, locationId, name.trim() || `Inventario ${selectedName}`);
      if (!result.inventory?.id) throw new Error("La API no devolvió el ID del inventario creado.");
      router.push(`/${tenantId}/inventory/detalle/${encodeURIComponent(result.inventory.id)}`);
      router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo crear el inventario"); }
    finally { setBusy(false); }
  }

  return <InventoryShell tenantId={tenantId} title="Nuevo inventario por ubicación">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <Link href={`/${tenantId}/inventory`} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
      <button type="button" disabled={loading || busy} onClick={() => void refreshLocations()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"><RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Actualizar ubicaciones</button>
    </div>
    <div className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
      <Card><CardHeader><CardTitle>Crear inventario físico</CardTitle><p className="text-sm text-neutral-500">Selecciona dónde se realizará el conteo. La API guardará la lista de EPC esperados tal como está en ese momento.</p></CardHeader><CardContent>
        {readOnly && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Tu perfil tiene acceso de solo consulta. No puedes crear inventarios.</p>}
        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <form className="space-y-5" onSubmit={(event) => void onCreate(event)}>
          <label className="block text-sm font-semibold">Ubicación o sububicación
            <select value={locationId} disabled={loading || busy} required onChange={(event) => setLocationId(event.target.value)} className="mt-2 w-full rounded-lg border bg-white px-3 py-2 font-normal">
              <option value="">{loading ? "Cargando ubicaciones..." : "Selecciona una ubicación"}</option>
              {locations.map((loc) => {
                const parent = locations.find((item) => item.id === loc.parentId);
                return <option key={loc.id} value={loc.id}>{parent ? `${parent.name} / ${loc.name}` : loc.name} ({loc.id})</option>;
              })}
            </select>
          </label>
          {!loading && locations.length === 0 && <p className="text-sm text-amber-700">No se encontraron ubicaciones. Verifica que existan en el tenant y que tengas acceso.</p>}
          {isParent && <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-800">Esta ubicación tiene sububicaciones. Según la API, seleccionar la ubicación principal incluye sus prendas y las de todas sus sububicaciones.</p>}
          <label className="block text-sm font-semibold">Nombre del inventario (opcional)
            <input type="text" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder={locationId ? `Inventario ${selectedName}` : "Inventario por ubicación"} className="mt-2 w-full rounded-lg border bg-white px-3 py-2 font-normal" />
          </label>
          <button type="submit" disabled={busy || loading || !locationId || readOnly} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"><MapPin className="h-4 w-4" /> {busy ? "Creando inventario..." : "Crear inventario"}</button>
        </form>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>¿Qué sucede al crearlo?</CardTitle></CardHeader><CardContent className="space-y-3 text-sm text-neutral-600">
        <p>1. La API congela la lista de activos esperados en la ubicación seleccionada.</p>
        <p>2. El inventario queda <strong>abierto</strong> y listo para recibir lecturas desde la handheld o capturas manuales.</p>
        <p>3. La pantalla de detalle mostrará encontrados, faltantes, adicionales y lecturas repetidas.</p>
        <p>4. La ubicación de los activos <strong>no se cambia automáticamente</strong> al crear o cerrar el inventario.</p>
        <p>5. Puedes cerrar incompleto solo después de confirmar explícitamente.</p>
      </CardContent></Card>
    </div>
  </InventoryShell>;
}
 