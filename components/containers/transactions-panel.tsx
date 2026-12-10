"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmployeeLoanDetail, loanDate, loanProgress, type ContainerEmployeeLoan } from "./employee-loan-detail";
import { AssetNameAndRfid, useContainerAssetNames } from "./asset-name-and-rfid";

type Transaction = Record<string, any>;
type Employee = { personnelId: string; name: string };
type Kind = "general" | "employee";
type Entry = { transaction: Transaction; kind: Kind; targetId: string; targetName: string };
type LoanRecord = Record<string, any>;
const str = (v: unknown) => String(v ?? "").trim();
const first = (...values: unknown[]) => values.map(str).find(Boolean) || "";
const mexicoDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const rawField = (t: Transaction, ...keys: string[]) => first(...keys.flatMap(k => [t[k], t.raw?.[k]]));
const rowContainer = (t: Transaction) => rawField(t, "containerId", "container_id");
const rowPersonnel = (t: Transaction) => rawField(t, "personnelId", "employeeId", "personnel_id");
const rowMode = (t: Transaction) => {
  const value = rawField(t, "mode", "movementType", "direction", "type").toLowerCase();
  return ["in", "entrada", "return", "returned"].includes(value) ? "in" :
    ["out", "salida", "delivery", "delivered"].includes(value) ? "out" : value;
};
const rowTime = (t: Transaction): Date | null => {
  const value = t.time ?? t.raw?.time ?? t.createdAt ?? t.raw?.createdAt ?? t.timestamp ?? t.raw?.timestamp;
  if (value && typeof value === "object") {
    const seconds = value._seconds ?? value.seconds;
    if (typeof seconds === "number") return new Date(seconds * 1000);
  }
  const n = Number(value);
  if (value !== "" && value != null && Number.isFinite(n) && n > 0) return new Date(n < 1e11 ? n * 1000 : n);
  const parsed = new Date(str(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};
const isoWeekStart = (d: Date) => {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() - (copy.getDay() + 6) % 7);
  return copy;
};
const asCsvCell = (v: unknown) => `"${str(v).replace(/"/g, '""')}"`;

export function ContainerTransactionsPanel({ tenantId, containers }: {
  tenantId: string;
  containers: { containerId: string; name: string }[];
}) {
  const [items, setItems] = useState<Transaction[]>([]);
  const [loansByEmployee, setLoansByEmployee] = useState<{ person: Employee; loans: LoanRecord[] }[]>([]);
  const [people, setPeople] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | Kind>("all");
  const [containerFilter, setContainerFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [day, setDay] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [displayMode, setDisplayMode] = useState<"grouped" | "table">("grouped");

  useEffect(() => {
    setLoaded(false); setItems([]); setPeople([]); setLoansByEmployee([]); setError(""); setNotice("");
    setKindFilter("all"); setContainerFilter(""); setEmployeeFilter("");
    setDay(""); setWeekOffset(0);
  }, [tenantId]);

  async function load() {
    setLoading(true); setError(""); setNotice("");
    try {
      const s = localStorage.getItem("cloudSessionToken") || "";
      const id = localStorage.getItem("cloudIdToken") || "";
      if (!s || !id) throw new Error("Sesión no disponible");
      const headers = { "x-session-token": s, Authorization: `Bearer ${id}`, "x-tenant-id": tenantId };
      // Misma fuente del historial general; ninguna escritura en Cloud API.
      const response = await fetch("/api/cloud/transactions?limit=5000", { headers, cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "No se pudieron consultar transacciones");
      const transactions = Array.isArray(data.transactions) ? data.transactions : [];
      // Personnel solo identifica a qué empleado corresponde un movimiento sin containerId.
      // Un fallo del catálogo no debe impedir consultar los generales.
      let employees: Employee[] = [];
      try {
        const peopleResponse = await fetch("/api/cloud/personnel/list", { method: "POST", headers, cache: "no-store" });
        const peopleData = await peopleResponse.json();
        if (!peopleResponse.ok || peopleData.status >= 400) throw new Error(peopleData.message || "No disponible");
        const unique = new Map<string, Employee>();
        for (const p of Array.isArray(peopleData.items) ? peopleData.items : []) {
          if (p?.active === false) continue;
          const personnelId = first(p?.personnelId, p?._id, p?.id);
          if (personnelId) unique.set(personnelId, { personnelId, name: first(p?.name, p?.Name, personnelId) });
        }
        employees = [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
      } catch {
        setNotice("No fue posible consultar Personnel. Los generales siguen visibles, pero los personales sin referencia explícita podrían no identificarse.");
      }
      // Los prestamos personales son otra fuente: Transactions no siempre contiene personnelId.
      // Se consulta solo a los empleados del tenant devueltos por Personnel.
      const groupedLoans: { person: Employee; loans: LoanRecord[] }[] = [];
      let loanErrors = 0;
      const loanHeaders = { ...headers, "Content-Type": "application/json" };
      // Lotes pequeños para evitar lanzar una solicitud por empleado simultaneamente.
      for (let offset = 0; offset < employees.length; offset += 5) {
        const batch = employees.slice(offset, offset + 5);
        const results = await Promise.all(batch.map(async person => {
          try {
            const res = await fetch("/api/container-employees/Loans/List", {
              method: "POST", headers: loanHeaders,
              body: JSON.stringify({ tenantId, sessionToken: s, idToken: id, personnelId: person.personnelId }), cache: "no-store",
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || Number(json.status) >= 400) throw new Error(json.message || `HTTP ${res.status}`);
            return { person, loans: (Array.isArray(json.items) ? json.items : []) as LoanRecord[] };
          } catch { loanErrors++; return { person, loans: [] as LoanRecord[] }; }
        }));
        groupedLoans.push(...results);
      }
      if (loanErrors) setNotice(`No se pudieron consultar los préstamos de ${loanErrors} empleado(s). El historial personal podría estar incompleto.`);
      setLoansByEmployee(groupedLoans);
      setPeople(employees); setItems(transactions); setLoaded(true);
    } catch (e: any) {
      setError(e?.message || "Error cargando transacciones");
    } finally { setLoading(false); }
  }

  const employeeNames = useMemo(() => new Map(people.map(p => [p.personnelId, p.name])), [people]);
  const containerNames = useMemo(() => new Map(containers.map(c => [c.containerId, c.name])), [containers]);
  const identified = useMemo<Entry[]>(() => {
    // Crear filas de salida y devolucion desde los prestamos confirmados.
    // No inferir operaciones personales a partir de EPC o nombre del operador.
    const personalEntries: Entry[] = [];
    const linkedTransactionIds = new Set<string>();
    for (const { person, loans } of loansByEmployee) {
      for (const loan of loans) {
        if (loan.tenantId && loan.tenantId !== tenantId) continue;
        if (str(loan.personnelId) !== person.personnelId) continue;
        const loanId = str(loan.loanId);
        if (!loanId) continue;
        const assets = Array.isArray(loan.assetIds) ? loan.assetIds : [];
        const outTransactionIds = Array.isArray(loan.transactionIds) ? loan.transactionIds : [];
        outTransactionIds.forEach((id: unknown) => { if (str(id)) linkedTransactionIds.add(str(id)); });
        assets.forEach((asset: unknown, idx: number) => personalEntries.push({
          transaction: { id: `loan:${loanId}:out:${idx}`, loanId, tenantId, personnelId: person.personnelId,
            mode: "out", assetId: str(asset), time: loan.createdAt, byName: str(loan.createdBy),
            source: "employee-loan" },
          kind: "employee", targetId: person.personnelId, targetName: person.name,
        }));
        const returns = Array.isArray(loan.returns) ? loan.returns : [];
        returns.forEach((r: LoanRecord, returnIndex: number) => {
          const returnAssets = Array.isArray(r.assetIds) ? r.assetIds : [];
          (Array.isArray(r.transactionIds) ? r.transactionIds : []).forEach((id: unknown) => {
            if (str(id)) linkedTransactionIds.add(str(id));
          });
          returnAssets.forEach((asset: unknown, idx: number) => personalEntries.push({
            transaction: { id: `loan:${loanId}:in:${returnIndex}:${idx}`, loanId, tenantId,
              personnelId: person.personnelId, mode: "in", assetId: str(asset),
              time: r.at, byName: str(r.by), source: "employee-loan" },
            kind: "employee", targetId: person.personnelId, targetName: person.name,
          }));
        });
      }
    }
    const generalEntries = items.flatMap<Entry>(transaction => {
    // No mezclar transacciones de otro tenant si el endpoint incluye esa propiedad.
    const recordTenant = rawField(transaction, "tenantId", "tenant_id");
    if (recordTenant && recordTenant !== tenantId) return [];
    const recordId = rawField(transaction, "id", "_id", "transactionId");
    if (recordId && linkedTransactionIds.has(recordId)) return [];
    const containerId = rowContainer(transaction);
    if (containerId) return [{ transaction, kind: "general" as const, targetId: containerId, targetName: containerNames.get(containerId) || containerId }];
    const personnelId = rowPersonnel(transaction);
    // Sin containerId, un personnelId reconocido permite asociar la lectura a su empleado.
    // No inferimos un empleado únicamente por nombre, EPC u operador.
    if (personnelId && (employeeNames.has(personnelId) || rawField(transaction, "loanId", "assignmentId"))) {
      return [{ transaction, kind: "employee" as const, targetId: personnelId, targetName: employeeNames.get(personnelId) || rawField(transaction, "personnelName", "employeeName") || personnelId }];
    }
    return [];
    });
    return [...generalEntries, ...personalEntries];
  }, [items, tenantId, employeeNames, containerNames, loansByEmployee]);
  const filtered = useMemo(() => identified.filter(e =>
    (kindFilter === "all" || e.kind === kindFilter) &&
    (!containerFilter || (e.kind === "general" && e.targetId === containerFilter)) &&
    (!employeeFilter || (e.kind === "employee" && e.targetId === employeeFilter)) &&
    (!day || (rowTime(e.transaction) && mexicoDate(rowTime(e.transaction)!) === day))
  ).sort((a, b) => (rowTime(b.transaction)?.getTime() || 0) - (rowTime(a.transaction)?.getTime() || 0)), [identified, kindFilter, containerFilter, employeeFilter, day]);
  const monday = useMemo(() => {
    const d = isoWeekStart(new Date()); d.setDate(d.getDate() + 7 * weekOffset); return d;
  }, [weekOffset]);
  const weeklyEntries = useMemo(() => identified.filter(e =>
    (kindFilter === "all" || e.kind === kindFilter) &&
    (!containerFilter || (e.kind === "general" && e.targetId === containerFilter)) &&
    (!employeeFilter || (e.kind === "employee" && e.targetId === employeeFilter))
  ), [identified, kindFilter, containerFilter, employeeFilter]);
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday); d.setDate(d.getDate() + i);
    const key = mexicoDate(d);
    const matching = weeklyEntries.filter(e => rowTime(e.transaction) && mexicoDate(rowTime(e.transaction)!) === key);
    return { key, count: matching.length, ins: matching.filter(e => rowMode(e.transaction) === "in").length, outs: matching.filter(e => rowMode(e.transaction) === "out").length };
  }), [monday, weeklyEntries]);

  // Cada préstamo es un ciclo independiente; no se mezclan préstamos de un mismo empleado.
  // Un filtro diario incluye préstamos que tuvieron salida O cualquier devolución ese día.
  const visibleLoans = useMemo(() => {
    return loansByEmployee.flatMap(({ person, loans }) => loans
      .filter(loan => (!loan.tenantId || loan.tenantId === tenantId) && str(loan.personnelId) === person.personnelId)
      .filter(loan => !!str(loan.loanId))
      .filter(loan => kindFilter !== "general" && (!employeeFilter || employeeFilter === person.personnelId))
      .filter(loan => !containerFilter)
      .filter(loan => !day || [loan.createdAt, ...(Array.isArray(loan.returns) ? loan.returns.map((r: LoanRecord) => r.at) : [])]
        .some(time => { const date = loanDate(time); return date && mexicoDate(date) === day; }))
      .map(loan => ({ person, loan: loan as ContainerEmployeeLoan })))
      .sort((a, b) => (loanDate(b.loan.createdAt)?.getTime() || 0) - (loanDate(a.loan.createdAt)?.getTime() || 0));
  }, [loansByEmployee, tenantId, kindFilter, employeeFilter, containerFilter, day]);

  // Los movimientos generales se agrupan por contenedor, manteniendo su historial individual.
  // No se asumen cierres o faltantes si esa información no viene de un préstamo.
  const visibleGeneralGroups = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    for (const entry of filtered) {
      if (entry.kind !== "general") continue;
      const list = groups.get(entry.targetId) ?? [];
      list.push(entry);
      groups.set(entry.targetId, list);
    }
    return [...groups.entries()].map(([containerId, entries]) => ({
      containerId, name: containerNames.get(containerId) || containerId,
      entries, ins: entries.filter(e => rowMode(e.transaction) === "in").length,
      outs: entries.filter(e => rowMode(e.transaction) === "out").length,
    }));
  }, [filtered, containerNames]);

  const assetNames = useContainerAssetNames(tenantId, [
    ...filtered.slice(0, 300).map(e => rawField(e.transaction, "assetCode", "assetId", "AssetTag")),
    ...visibleLoans.flatMap(e => e.loan.assetIds || []),
  ]);

  function csv() {
    const rows = [["Fecha MX", "Tipo contenedor", "Contenedor/Empleado", "Movimiento", "Nombre de prenda", "RFID", "Operador"], ...filtered.map(({ transaction: t, kind, targetName }) => [
      rowTime(t)?.toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) || "",
      kind === "general" ? "General" : "Por empleado", targetName, rowMode(t),
      assetNames[rawField(t, "assetCode", "assetId", "AssetTag")] || "", rawField(t, "assetCode", "assetId", "AssetTag"), rawField(t, "byName", "byEmail", "operatorName"),
    ])];
    const content = "\uFEFF" + rows.map(r => r.map(asCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `contenedores-transacciones-${day || "consulta"}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="space-y-5">
    <div className="rounded-xl border bg-white p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <div><h2 className="text-lg font-semibold">Transacciones por contenedor</h2><p className="text-sm text-neutral-500">Movimientos generales y por empleado del tenant.</p></div>
        <Button onClick={load} disabled={loading}>{loading ? "Actualizando..." : "Actualizar transacciones"}</Button>
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{notice}</p>}
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-sm">Tipo de contenedor
          <select className="mt-1 block rounded-md border bg-white p-2" value={kindFilter} onChange={e => { setKindFilter(e.target.value as "all" | Kind); setContainerFilter(""); setEmployeeFilter(""); }}>
            <option value="all">Todos</option><option value="general">Generales</option><option value="employee">Por empleado</option>
          </select>
        </label>
        {kindFilter === "general" && <label className="text-sm">Contenedor
          <select className="mt-1 block rounded-md border bg-white p-2" value={containerFilter} onChange={e => setContainerFilter(e.target.value)}>
            <option value="">Todos los generales</option>{containers.map(c => <option key={c.containerId} value={c.containerId}>{c.name}</option>)}
          </select>
        </label>}
        {kindFilter === "employee" && <label className="text-sm">Empleado
          <select className="mt-1 block rounded-md border bg-white p-2" value={employeeFilter} onChange={e => setEmployeeFilter(e.target.value)}>
            <option value="">Todos los empleados</option>{people.map(p => <option key={p.personnelId} value={p.personnelId}>{p.name}</option>)}
          </select>
        </label>}
        <label className="text-sm">Día específico<Input className="mt-1" type="date" value={day} onChange={e => setDay(e.target.value)} /></label>
        <Button variant="outline" disabled={!loaded} onClick={csv}>Exportar consulta CSV</Button>
      </div>
      {loaded && <p className="text-xs text-neutral-500">{identified.length} movimiento(s) identificados entre contenedores generales y préstamos por empleado; {items.filter(t => !rowContainer(t) && !rowPersonnel(t)).length} transacciones generales sin referencia. Máximo solicitado: 5000 registros. Los préstamos personales se consultan por empleado (máximo 100 por persona).</p>}
    </div>
    <div className="rounded-xl border bg-white p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">Resumen semanal · {week[0]?.key} a {week[6]?.key}</h3>
        <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setWeekOffset(x => x - 1)}>Semana anterior</Button><Button variant="outline" size="sm" disabled={weekOffset >= 0} onClick={() => setWeekOffset(x => x + 1)}>Siguiente</Button></div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">{week.map(d => <button key={d.key} type="button" className="rounded-lg border p-2 text-left hover:bg-neutral-50" onClick={() => setDay(d.key)}><div className="text-xs text-neutral-500">{d.key.slice(5)}</div><div className="text-xl font-bold">{loaded ? d.count : "—"}</div><div className="text-xs text-neutral-500">{d.ins} entradas · {d.outs} salidas</div></button>)}</div>
    </div>
    <div className="rounded-xl border bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-semibold">Actividad de contenedores</h3><p className="text-xs text-neutral-500">Agrupada por préstamo personal o contenedor general.</p></div>
        <div className="flex rounded-lg border p-1 text-sm" role="group" aria-label="Modo de visualización">
          <button type="button" onClick={() => setDisplayMode("grouped")} className={`rounded-md px-3 py-2 ${displayMode === "grouped" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100"}`}>Por préstamo / contenedor</button>
          <button type="button" onClick={() => setDisplayMode("table")} className={`rounded-md px-3 py-2 ${displayMode === "table" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100"}`}>Historial detallado</button>
        </div>
      </div>
      {displayMode === "grouped" && <div className="space-y-4">
        {!loaded && <p className="text-sm text-neutral-500">Presiona Actualizar transacciones para cargar los movimientos.</p>}
        {loaded && visibleLoans.length === 0 && visibleGeneralGroups.length === 0 && <p className="rounded-lg bg-neutral-50 p-4 text-sm text-neutral-500">No hay préstamos ni contenedores identificados con estos filtros.</p>}
        {visibleLoans.map(({ person, loan }) => {
          const progress = loanProgress(loan);
          return <div key={`employee-${person.personnelId}-${loan.loanId}`} className="rounded-xl border p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h4 className="text-lg font-semibold">{person.name}</h4><p className="text-xs text-neutral-500">Por empleado · ID {person.personnelId}</p></div>
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${progress.missing.length ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"}`}>
                {progress.missing.length ? `${progress.missing.length} pendiente(s)` : "Completo"}
              </span>
            </div>
            <EmployeeLoanDetail loan={loan} compact assetNames={assetNames} />
          </div>;
        })}
        {visibleGeneralGroups.map(group => <div key={`general-${group.containerId}`} className="rounded-xl border p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h4 className="text-lg font-semibold">{group.name}</h4><p className="text-xs text-neutral-500">Contenedor general · {group.containerId}</p></div>
            <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs">{group.entries.length} movimientos</span>
          </div>
          <div className="flex flex-wrap gap-2 text-sm"><span className="rounded-lg bg-neutral-50 px-3 py-2">{group.outs} salidas</span><span className="rounded-lg bg-neutral-50 px-3 py-2">{group.ins} entradas</span></div>
          <div className="space-y-2">
            {group.entries.map((entry, index) => <div key={`${rawField(entry.transaction, "id", "_id", "transactionId")}-${index}`} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border p-3 text-sm">
              <div><p className="font-medium">{rowMode(entry.transaction) === "in" ? "Entrada" : rowMode(entry.transaction) === "out" ? "Salida" : "Movimiento"} · {rowTime(entry.transaction)?.toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) || "Fecha no disponible"}</p>
                <div className="mt-1"><AssetNameAndRfid id={rawField(entry.transaction, "assetCode", "assetId", "AssetTag") || "—"} names={assetNames} /></div>
              </div>
            </div>)}
          </div>
        </div>)}
      </div>}
    </div>
    {displayMode === "table" && <div className="rounded-xl border bg-white p-5 shadow-sm">
      <h3 className="mb-3 font-semibold">Detalle de movimientos ({filtered.length})</h3>
      <div className="max-h-[580px] overflow-auto"><table className="w-full min-w-[680px] text-sm"><thead className="sticky top-0 bg-neutral-100 text-left"><tr><th className="p-2">Fecha</th><th className="p-2">Categoría</th><th className="p-2">Contenedor / empleado</th><th className="p-2">Movimiento</th><th className="p-2">Activo</th><th className="p-2">Operador</th></tr></thead>
        <tbody>{filtered.slice(0, 300).map(({ transaction: t, kind, targetName }, i) => <tr className="border-t" key={`${str(t.id || t._id || t.raw?._id)}-${i}`}><td className="p-2">{rowTime(t)?.toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) || "—"}</td><td className="p-2">{kind === "general" ? "General" : "Por empleado"}</td><td className="p-2">{targetName}</td><td className="p-2">{rowMode(t) || "—"}</td><td className="p-2"><AssetNameAndRfid id={rawField(t, "assetCode", "assetId", "AssetTag") || "—"} names={assetNames} /></td><td className="p-2">{rawField(t, "byName", "byEmail", "operatorName") || "—"}</td></tr>)}
          {filtered.length === 0 && <tr><td className="p-5 text-neutral-500" colSpan={6}>{loaded ? "No hay movimientos identificados para este filtro. Revisa el contador de registros sin referencia." : "Presiona Actualizar transacciones para cargar datos."}</td></tr>}
        </tbody></table></div>
      {filtered.length > 300 && <p className="mt-2 text-xs text-neutral-500">Mostrando 300 filas; el CSV incluye todos los movimientos cargados y filtrados.</p>}
    </div>}
  </div>;
}
