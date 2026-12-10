// app/[tenant]/inventory/detalle/[id]/page.tsx
"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, FileText, RefreshCcw, Trash2, CheckCircle2, AlertTriangle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { useTenant } from "@/components/tenant-context";
import { InventoryShell } from "@/components/inventory/inventory-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  closeInventory, deleteOpenInventory, getInventoryDetail, registerInventoryManualRead,
  inventoryCount, inventoryDate, inventoryLocation, inventoryPdfUrl,
  type InventoryDetailResponse, type InventoryItem, type InventoryRead, InventoryApiError,
} from "@/lib/inventory-api";

type ReadFilter = "all" | "found" | "extra" | "duplicate";
function readLabel(status?: string) {
  return status === "found" ? "Encontrado" : status === "extra" ? "Adicional por revisar" :
    status === "duplicate" ? "Repetido" : status || "Sin estado";
}
function readClasses(status?: string) {
  return status === "found" ? "bg-green-100 text-green-800" : status === "extra" ?
    "bg-amber-100 text-amber-800" : "bg-neutral-100 text-neutral-700";
}

export default function DetalleInventarioPage() {
  const routeTenant = useTenant();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const inventoryId = params?.id || "";
  const base = `/${routeTenant}/inventory`;
  const [detail, setDetail] = useState<InventoryDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [manualTag, setManualTag] = useState("");
  const [query, setQuery] = useState("");
  const [readFilter, setReadFilter] = useState<ReadFilter>("all");
  const [readOnly, setReadOnly] = useState(true);
  useEffect(() => { setReadOnly((window.localStorage.getItem("cloudUserRole") || "").toLowerCase() === "view_location"); }, []);

  const refresh = useCallback(async () => {
    if (!routeTenant || !inventoryId) return;
    setLoading(true);
    setError("");
    try { setDetail(await getInventoryDetail(routeTenant, inventoryId)); }
    catch (err) { setError(err instanceof Error ? err.message : "Error cargando detalle"); }
    finally { setLoading(false); }
  }, [routeTenant, inventoryId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const inv = detail?.inventory;
  const expectedAssets = useMemo(() => new Map(
    (inv?.expectedAssetsPreview || []).map((asset) => [String(asset.tag || "").trim(), asset])
  ), [inv?.expectedAssetsPreview]);
  // Create aun no guarda missingTags; antes de la primera lectura los esperados son faltantes.
  const missingTags = useMemo(() => {
    if (Array.isArray(inv?.missingTags)) return inv.missingTags;
    if (inv && inventoryCount(inv.foundTotal) === 0 && Array.isArray(inv.expectedTags)) return inv.expectedTags;
    return [];
  }, [inv]);
  const visibleMissing = useMemo(() => missingTags.filter(
    (tag) => !query.trim() || tag.toLowerCase().includes(query.toLowerCase().trim()) ||
    String(expectedAssets.get(tag)?.name || "").toLowerCase().includes(query.toLowerCase().trim())
  ).slice(0, 150), [missingTags, query, expectedAssets]);
  const filteredReads = useMemo(() => (detail?.reads || []).filter((read) =>
    (readFilter === "all" || read.status === readFilter) &&
    (!query.trim() || String(read.tag || "").toLowerCase().includes(query.toLowerCase().trim()))
  ), [detail?.reads, readFilter, query]);

  async function onRead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const tag = manualTag.trim();
    if (!inv || inv.status !== "open" || !tag || busy || readOnly) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await registerInventoryManualRead(routeTenant, inventoryId, tag);
      setManualTag("");
      setNotice(`EPC ${tag}: ${readLabel(res.readStatus)}. La lectura se guardó; no se modificó la ubicación del activo.`);
      setDetail(await getInventoryDetail(routeTenant, inventoryId));
    } catch (err) { setError(err instanceof Error ? err.message : "Error guardando EPC"); }
    finally { setBusy(false); }
  }

  async function onClose() {
    if (!inv || inv.status !== "open" || busy || readOnly) return;
    setBusy(true); setError(""); setNotice("");
    try {
      // Actualizar antes de pedir confirmacion: la handheld puede haber enviado mas lecturas.
      const latest = await getInventoryDetail(routeTenant, inventoryId);
      setDetail(latest);
      if (latest.inventory.status !== "open") {
        setNotice("Este inventario ya estaba cerrado."); return;
      }
      const missing = inventoryCount(latest.inventory.missingTotal);
      const text = missing > 0
        ? `Este inventario aún tiene ${missing} pieza(s) faltante(s).\n\n¿Seguro que deseas CERRARLO INCOMPLETO? Se generará el PDF final y ya no podrás agregar lecturas.\n\nCancelar = dejar abierto.`
        : "¿Confirmas cerrar el inventario? Se generará el reporte PDF final y ya no se podrán agregar lecturas.";
      if (!window.confirm(text)) return;
      const result = await closeInventory(routeTenant, inventoryId, missing > 0);
      setNotice(result.inventory.result === "incomplete" ? "Inventario cerrado como incompleto. Revisa el PDF final." : "Inventario cerrado correctamente. Revisa el PDF final.");
      setDetail(await getInventoryDetail(routeTenant, inventoryId));
    } catch (err) {
      if (err instanceof InventoryApiError && err.status === 409) {
        setError("El inventario cambió mientras intentabas cerrarlo. Actualiza y vuelve a confirmar el cierre incompleto.");
      } else { setError(err instanceof Error ? err.message : "Error al cerrar inventario"); }
    } finally { setBusy(false); }
  }

  async function onDelete() {
    if (!inv || inv.status !== "open" || busy || readOnly) return;
    const input = window.prompt(`Vas a borrar definitivamente «${inv.name}» y todas sus lecturas.\n\nEscribe ELIMINAR para confirmar.`);
    if (input !== "ELIMINAR") return;
    setBusy(true); setError(""); setNotice("");
    try {
      await deleteOpenInventory(routeTenant, inventoryId);
      router.push(`${base}/abiertos`);
      router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo borrar el inventario"); }
    finally { setBusy(false); }
  }

  const summary = inv ? [
    { label: "Esperados", value: inv.expectedTotal, style: "border-t-blue-600" },
    { label: "Encontrados", value: inv.foundTotal, style: "border-t-green-600" },
    { label: "Faltantes", value: inv.missingTotal, style: "border-t-red-500" },
    { label: "Adicionales", value: inv.extraTotal, style: "border-t-violet-600" },
  ] : [];
  const pdfUrl = inv ? inventoryPdfUrl(inv) : null;

  return (
    <InventoryShell tenantId={routeTenant} title="Detalle de inventario">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={base} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
        <button type="button" disabled={loading || busy} onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"><RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Actualizar</button>
      </div>
      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">{notice}</p>}
      {loading ? <p className="py-10 text-sm text-neutral-500">Cargando inventario y lecturas...</p> : !inv ? (
        <Card><CardContent className="py-10 text-sm text-neutral-600">No se encontró este inventario.</CardContent></Card>
      ) : <>
        <Card>
          <CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle className="text-xl">{inv.name}</CardTitle><p className="mt-1 text-sm text-neutral-500">{inventoryLocation(inv)}</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${inv.status === "open" ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>{inv.status === "open" ? "Abierto" : inv.result === "incomplete" ? "Cerrado incompleto" : "Cerrado"}</span></div></CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div><dt className="text-neutral-500">Progreso</dt><dd className="mt-1 font-semibold">{inv.progressText || `${inventoryCount(inv.foundTotal)}/${inventoryCount(inv.expectedTotal)}`}</dd></div>
              <div><dt className="text-neutral-500">Resultado</dt><dd className="mt-1 font-semibold">{inv.status === "open" ? "En proceso" : inv.result === "complete" ? "Completo" : inv.result === "incomplete" ? "Incompleto" : "Sin clasificar"}</dd></div>
              <div><dt className="text-neutral-500">Creado el</dt><dd className="mt-1 font-semibold">{inventoryDate(inv.createdAtIso || inv.createdAt)}</dd></div>
              <div><dt className="text-neutral-500">Cerrado el</dt><dd className="mt-1 font-semibold">{inventoryDate(inv.closedAtIso || inv.closedAt)}</dd></div>
              <div><dt className="text-neutral-500">Creado por</dt><dd className="mt-1 font-semibold">{inv.createdBy?.email || "-"}</dd></div>
              <div><dt className="text-neutral-500">Cerrado por</dt><dd className="mt-1 font-semibold">{inv.closedBy?.name || inv.closedBy?.email || "-"}</dd></div>
            </dl>
          </CardContent>
        </Card>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{summary.map((s) => <Card key={s.label} className={`border-t-4 ${s.style}`}><CardHeader className="pb-2"><CardTitle className="text-sm text-neutral-500">{s.label}</CardTitle></CardHeader><CardContent><p className="text-3xl font-extrabold tabular-nums">{inventoryCount(s.value)}</p></CardContent></Card>)}</div>

        {inv.status === "open" && readOnly && <p className="mt-5 rounded-lg border bg-white p-4 text-sm text-neutral-600">Tu perfil es de solo consulta. Puedes revisar el conteo, pero no agregar lecturas, cerrarlo ni borrarlo.</p>}
        {inv.status === "open" && !readOnly && <Card className="mt-5"><CardHeader><CardTitle>Continuar o terminar conteo</CardTitle><p className="text-sm text-neutral-500">Puedes continuar leyendo desde la handheld o capturar manualmente un EPC aquí. Cerrar no cambia ubicaciones de activos.</p></CardHeader><CardContent>
          <form onSubmit={(event) => void onRead(event)} className="flex flex-wrap items-end gap-3">
            <label className="min-w-[220px] flex-1 text-sm font-medium">EPC / RFID manual<input aria-label="EPC manual" value={manualTag} onChange={(event) => setManualTag(event.target.value)} placeholder="Escribe o pega una etiqueta" maxLength={256} autoComplete="off" className="mt-1 w-full rounded-lg border bg-white px-3 py-2 font-normal" /></label>
            <button disabled={busy || !manualTag.trim()} type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">Guardar lectura</button>
          </form>
          <p className="mt-2 text-xs text-neutral-500">Una lectura adicional solo indica que el EPC no estaba en la lista esperada de este inventario. No lo registra ni lo mueve automáticamente.</p>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t pt-5">
            <button disabled={busy} onClick={() => void onClose()} type="button" className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /> Cerrar inventario</button>
            <button disabled={busy} onClick={() => void onDelete()} type="button" className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Eliminar abierto</button>
          </div>
          {inventoryCount(inv.missingTotal) > 0 && <p className="mt-3 flex items-start gap-2 text-xs text-amber-700"><AlertTriangle className="h-4 w-4 shrink-0" /> Si cierras ahora, tendrás que confirmar que lo quieres dejar incompleto. Cancelar conserva el inventario abierto.</p>}
        </CardContent></Card>}

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>Lecturas del conteo</CardTitle></CardHeader><CardContent><p className="text-sm text-neutral-600">EPC únicos leídos: <strong>{inventoryCount(inv.readTotal)}</strong></p><p className="mt-2 text-sm text-neutral-600">Eventos repetidos: <strong>{inventoryCount(inv.duplicateTotal)}</strong></p><p className="mt-3 text-xs text-neutral-500">La API devuelve un máximo de 500 lecturas recientes en esta tabla. Los totales proceden del inventario completo.</p></CardContent></Card>
          <Card><CardHeader><CardTitle>Reporte final</CardTitle></CardHeader><CardContent>{pdfUrl ? <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700"><FileText className="h-4 w-4" /> Abrir PDF</a> : <p className="text-sm text-neutral-500">{inv.status === "open" ? "El PDF se genera al cerrar el inventario." : "No hay enlace firmado disponible para este PDF."}</p>}<p className="mt-3 text-xs text-neutral-500">Los enlaces PDF firmados pueden caducar. La API actual no ofrece renovación del enlace.</p></CardContent></Card>
        </div>

        <div className="mt-5"><label className="block text-sm font-semibold" htmlFor="inventory-search">Buscar EPC o nombre</label><input id="inventory-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filtrar las listas de abajo" className="mt-2 w-full max-w-md rounded-lg border bg-white px-3 py-2 text-sm" /></div>
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <Card><CardHeader><CardTitle>Faltantes ({inventoryCount(inv.missingTotal)})</CardTitle><p className="text-xs text-neutral-500">EPC esperados que no han sido detectados. Los nombres se muestran solo cuando están en la vista previa guardada por la API.</p></CardHeader><CardContent>
            {missingTags.length === 0 && inventoryCount(inv.missingTotal) > 0 ? <p className="py-6 text-sm text-amber-700">La API reporta faltantes, pero no devolvió su lista de EPC. Actualiza para consultar el estado más reciente.</p> : missingTags.length === 0 ? <p className="py-6 text-sm text-green-700">No hay faltantes.</p> : visibleMissing.length === 0 ? <p className="py-6 text-sm text-neutral-500">Sin coincidencias.</p> : <><div className="max-h-[400px] overflow-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-white"><tr className="border-b text-neutral-500"><th className="py-2 pr-3">EPC</th><th className="py-2">Prenda / activo</th></tr></thead><tbody>{visibleMissing.map((tag, index) => <tr key={`${tag}-${index}`} className="border-b"><td className="break-all py-3 pr-3 font-mono text-xs">{tag}</td><td className="py-3">{expectedAssets.get(tag)?.name || expectedAssets.get(tag)?.type || "Sin datos en vista previa"}</td></tr>)}</tbody></table></div>{missingTags.length > 150 && <p className="mt-3 text-xs text-neutral-500">Mostrando hasta 150 resultados; usa el filtro para buscar otros EPC.</p>}</>}
          </CardContent></Card>
          <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle>Lecturas recibidas</CardTitle><select aria-label="Filtrar estado de lecturas" className="rounded-lg border bg-white px-3 py-2 text-sm" value={readFilter} onChange={(event) => setReadFilter(event.target.value as ReadFilter)}><option value="all">Todas</option><option value="found">Encontradas</option><option value="extra">Adicionales</option><option value="duplicate">Repetidas</option></select></div><p className="text-xs text-neutral-500">"Adicional" NO equivale necesariamente a "No registrado" ni a "Ubicación incorrecta".</p></CardHeader><CardContent>
            {filteredReads.length === 0 ? <p className="py-6 text-sm text-neutral-500">No hay lecturas para este filtro.</p> : <div className="max-h-[400px] overflow-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-white"><tr className="border-b text-neutral-500"><th className="py-2 pr-3">EPC</th><th className="py-2 pr-3">Resultado</th><th className="py-2">Fecha</th></tr></thead><tbody>{filteredReads.map((read: InventoryRead) => <tr key={read.id} className="border-b"><td className="break-all py-3 pr-3 font-mono text-xs">{read.tag || "-"}</td><td className="py-3 pr-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${readClasses(read.status)}`}>{readLabel(read.status)}</span></td><td className="py-3 text-xs">{inventoryDate(read.readAtIso || read.readAt)}</td></tr>)}</tbody></table></div>}
          </CardContent></Card>
        </div>
        <p className="mt-4 text-xs text-neutral-500">No se actualizan ubicaciones ni estados de prendas desde esta pantalla. La revisión y el movimiento autorizado de EPC adicionales requieren un endpoint específico en la API.</p>
      </>}
    </InventoryShell>
  );
}
