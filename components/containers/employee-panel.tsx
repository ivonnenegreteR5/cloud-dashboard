"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmployeeLoanDetail } from "./employee-loan-detail";
import { AssetNameAndRfid, useContainerAssetNames } from "./asset-name-and-rfid";


type Employee = { personnelId: string; name: string; locationId?: string };
type Generic = { assetType: string; quantity: number };
type Assignment = { exists?: boolean; version?: number; dedicatedAssetIds?: string[]; genericRequirements?: Generic[]; updatedAt?: unknown; updatedBy?: string };
type Loan = { loanId: string; status?: string; assetIds?: string[]; returnedAssetIds?: string[]; createdAt?: unknown; updatedAt?: unknown };
type Call = (path: string, body?: Record<string, unknown>) => Promise<any>;
type Dedicated = { id: string; tag: string; assetType: string };
const normalizeEpc = (value: string) => value.trim().toUpperCase().replace(/[^0-9A-Z]/g, "");
function normalizeEmployee(raw: any): Employee | null {
  const personnelId = String(raw?.personnelId ?? raw?._id ?? raw?.id ?? "").trim();
  if (!personnelId || raw?.active === false) return null;
  return { personnelId, name: String(raw?.name ?? raw?.Name ?? personnelId), locationId: String(raw?.locationId ?? raw?.Location ?? "") };
}

export function ContainerEmployeePanel({ call, tenantId }: { call: Call; tenantId: string }) {
  // Mantiene la funcion de consulta actualizada sin recargar
  // el catalogo en cada render del Dashboard.
  const callRef = useRef<Call>(call);
  callRef.current = call;
  const [people, setPeople] = useState<Employee[]>([]);
  const [filter, setFilter] = useState("");
  const [credential, setCredential] = useState("");
  const [showCreateEmployee, setShowCreateEmployee] = useState(false);
  const [newEmployeeName, setNewEmployeeName] = useState("");
  const [newEmployeeCode, setNewEmployeeCode] = useState("");

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [assignment, setAssignment] = useState<Assignment>({});
  const [dedicated, setDedicated] = useState<Dedicated[]>([]);
  const [epc, setEpc] = useState("");
  const [catalog, setCatalog] = useState<string[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [generics, setGenerics] = useState<Generic[]>([]);
  const [type, setType] = useState("");
  const [qty, setQty] = useState("1");
  const [loans, setLoans] = useState<Loan[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(false);

  const loadPeople = useCallback(async () => {
    if (!tenantId) return;
    setLoadingPeople(true); setError("");
    try {
      const sessionToken = localStorage.getItem("cloudSessionToken") || "";
      const idToken = localStorage.getItem("cloudIdToken") || "";
      if (!sessionToken || !idToken) throw new Error("Inicia sesión para consultar empleados");
      const res = await fetch("/api/cloud/personnel/list", {
        method: "POST", cache: "no-store",
        headers: { "x-session-token": sessionToken, "x-tenant-id": tenantId, Authorization: `Bearer ${idToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status >= 400) throw new Error(data.message || "No se pudo consultar la lista de empleados");
      const unique = new Map<string, Employee>();
      for (const raw of Array.isArray(data.items) ? data.items : []) {
        const person = normalizeEmployee(raw);
        if (person) unique.set(person.personnelId, person);
      }
      setPeople([...unique.values()].sort((a, b) => a.name.localeCompare(b.name, "es")));
    } catch (e: any) { setError(e?.message || "Error consultando empleados"); }
    finally { setLoadingPeople(false); }
  }, [tenantId]);

  useEffect(() => { setPeople([]); setEmployee(null); setFilter(""); setPage(0); void loadPeople(); }, [loadPeople]);

  const filtered = useMemo(() => people.filter(p => `${p.name} ${p.personnelId} ${p.locationId ?? ""}`.toLocaleLowerCase("es").includes(filter.trim().toLocaleLowerCase("es"))), [people, filter]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 3));
  const visible = filtered.slice(page * 3, (page + 1) * 3);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await action(); } catch (e: any) { setError(e?.message || "No se pudo completar la operación"); }
    finally { setBusy(false); }
  }


  async function identifyByBarcode() {
    const code = credential.trim();

    if (!code) {
      throw new Error("Escanea o escribe una credencial");
    }

    const result = await call("Employees/Identify", {
      credential: code,
    });

    const person = normalizeEmployee(result.data);

    if (!person) {
      throw new Error("No se encontro un empleado con esta credencial");
    }

    await selectPerson(person);
    setMessage(`Empleado identificado: ${person.name}`);
  }

  async function createEmployee() {
    const name = newEmployeeName.trim().replace(/\s+/g, " ");
    const employeeCode = newEmployeeCode.trim();

    if (name.length < 2 || name.length > 120) {
      throw new Error("El nombre debe tener entre 2 y 120 caracteres");
    }

    if (!/^[A-Za-z0-9_-]{2,40}$/.test(employeeCode)) {
      throw new Error(
        "El identificador debe tener entre 2 y 40 caracteres, sin espacios"
      );
    }

    const result = await call("Employees/Create", {
      name,
      employeeCode,
    });

    const personnelId = String(
      result?.data?.personnelId || ""
    ).trim();

    if (!personnelId) {
      throw new Error(
        "La API no devolvio el identificador del empleado creado"
      );
    }

    const person: Employee = {
      personnelId,
      name,
      locationId: "",
    };

    setPeople(previous =>
      [...previous.filter(p => p.personnelId !== personnelId), person]
        .sort((a, b) => a.name.localeCompare(b.name, "es"))
    );

    setFilter("");
    setPage(0);
    setShowCreateEmployee(false);
    setNewEmployeeName("");
    setNewEmployeeCode("");

    await selectPerson(person);

    setMessage(
      `Empleado ${name} creado correctamente. Ya puedes asignarle sus prendas.`
    );
  }

  async function selectPerson(p: Employee) {
    setEmployee(p); setEditing(false); setAssignment({}); setLoans([]);
    const [assigned, loanResponse] = await Promise.all([
      call("Assignments/Get", { personnelId: p.personnelId }),
      call("Loans/List", { personnelId: p.personnelId }),
    ]);
    const a: Assignment = assigned.data || {};
    setAssignment(a);
    // IDs guardados anteriormente: no perderlos al abrir/editar.
    setDedicated((a.dedicatedAssetIds || []).map(id => ({ id, tag: id, assetType: "Prenda existente" })));
    setGenerics(a.genericRequirements || []);
    setLoans(Array.isArray(loanResponse.items) ? loanResponse.items : []);
  }
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    setCatalog([]);
    setType("");
    setCatalogLoading(true);
    callRef.current("Catalog/Types").then(result => {
      if (!cancelled) setCatalog((Array.isArray(result.items) ? result.items : [])
        .map((x: any) => String(x?.assetType || "").trim()).filter(Boolean));
    }).catch(e => { if (!cancelled) setError(e?.message || "No se pudo obtener el catalogo"); })
      .finally(() => { if (!cancelled) setCatalogLoading(false); });
    return () => { cancelled = true; };
  }, [tenantId]);

  async function addExclusive() {
    const tag = normalizeEpc(epc);
    if (!tag) throw new Error("Escanea una etiqueta EPC");
    const result = await call("Assets/LookupMany", { epcs: [tag] });
    const asset = result?.found?.[tag];
    if (!asset?.id || asset.tenantId !== tenantId) throw new Error("RFID no encontrado en este cliente");
    if (dedicated.some(a => a.id === asset.id)) throw new Error("Esta prenda ya fue agregada");
    setDedicated(old => [...old, { id: String(asset.id), tag: String(asset.AssetTag || tag), assetType: String(asset.AssetType || asset.type || "Sin tipo") }]);
    setEpc("");
  }


  // Recibe prendas escaneadas desde la tablet con R3.
  // No guarda asignaciones ni genera movimientos.
  async function receiveTabletRfids() {
    if (!employee) throw new Error("Selecciona un empleado");

    const result = await call("ScanAssignments/Get", {
      personnelId: employee.personnelId,
    });

    const rawTags: unknown[] = Array.isArray(result?.data?.epcs)
      ? result.data.epcs
      : [];

    const tags: string[] = [...new Set<string>(
      rawTags
        .filter((x): x is string => typeof x === "string")
        .map(normalizeEpc)
        .filter(Boolean)
    )];

    if (!tags.length) {
      throw new Error(
        "No hay lecturas recientes para este empleado y usuario. Envia primero desde la tablet."
      );
    }

    const lookup = await call("Assets/LookupMany", { epcs: tags });
    const found = lookup?.found || {};
    const received: Dedicated[] = [];
    const missing: string[] = [];

    for (const tag of tags) {
      const asset = found[tag];
      if (!asset?.id || asset.tenantId !== tenantId) {
        missing.push(tag);
        continue;
      }

      received.push({
        id: String(asset.id),
        tag: String(asset.AssetTag || tag),
        assetType: String(
          asset.AssetType || asset.type || "Sin tipo"
        ),
      });
    }

    if (!received.length) {
      throw new Error("Ninguna de las etiquetas recibidas existe en este cliente.");
    }

    const existing = new Set(dedicated.map(a => a.id));
    const additions = received.filter(a => !existing.has(a.id));

    setDedicated(old => {
      const ids = new Set(old.map(a => a.id));
      return [
        ...old,
        ...additions.filter(a => !ids.has(a.id)),
      ];
    });

    setMessage(
      `${additions.length} prendas agregadas al formulario. ` +
      `${missing.length} RFID no encontrados. ` +
      "Revisa las prendas y pulsa Guardar asignacion."
    );
  }

  const assetNames = useContainerAssetNames(tenantId, [
    ...(assignment.dedicatedAssetIds || []),
    ...dedicated.map(a => a.tag),
    ...loans.flatMap(l => l.assetIds || []),
  ]);
  const openLoans = loans.filter(l => l.status !== "closed").length;
  return <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
    <section className="rounded-xl border bg-white p-5 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-2"><div><h2 className="text-lg font-semibold">Empleados</h2><p className="text-sm text-neutral-500">Selecciona uno para crear o consultar su contenedor personal.</p></div><Button size="sm" variant="outline" disabled={loadingPeople || busy} onClick={loadPeople}>Actualizar</Button></div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-neutral-500">
          Los empleados no necesitan una cuenta de acceso.
        </p>

        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => setShowCreateEmployee(v => !v)}
        >
          {showCreateEmployee ? "Cancelar" : "+ Nuevo empleado"}
        </Button>
      </div>

      {showCreateEmployee && (
        <div className="space-y-3 rounded-xl border bg-neutral-50 p-4">
          <div>
            <h3 className="text-sm font-semibold">Nuevo empleado</h3>
            <p className="text-xs text-neutral-500">
              Registra al empleado sin correo ni contraseña.
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="new-container-employee-name"
              className="text-sm font-medium"
            >
              Nombre completo
            </label>
            <Input
              id="new-container-employee-name"
              value={newEmployeeName}
              maxLength={120}
              disabled={busy}
              onChange={e => setNewEmployeeName(e.target.value)}
              placeholder="Ej. Maria Garcia"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="new-container-employee-code"
              className="text-sm font-medium"
            >
              Identificador
            </label>
            <Input
              id="new-container-employee-code"
              value={newEmployeeCode}
              maxLength={40}
              disabled={busy}
              onChange={e => setNewEmployeeCode(e.target.value)}
              placeholder="Ej. EMP004"
            />
            <p className="text-xs text-neutral-500">
              Usa letras, numeros, guion o guion bajo.
              No se puede cambiar despues.
            </p>
          </div>

          <Button
            type="button"
            className="w-full"
            disabled={
              busy ||
              newEmployeeName.trim().length < 2 ||
              !/^[A-Za-z0-9_-]{2,40}$/.test(newEmployeeCode.trim())
            }
            onClick={() => run(createEmployee)}
          >
            {busy ? "Guardando..." : "Crear empleado"}
          </Button>
        </div>
      )}

      <Input value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }} placeholder="Buscar por nombre" aria-label="Buscar empleados" />
      <p className="text-xs text-neutral-500">{loadingPeople ? "Cargando empleados..." : `${filtered.length} empleado(s) en la lista`}</p>
      <div className="max-h-[230px] overflow-y-auto space-y-2">
        {!loadingPeople && !filtered.length && <p className="rounded-lg border p-4 text-sm text-neutral-500">{people.length ? "Ningún empleado coincide con la búsqueda." : "No hay empleados disponibles en la consulta."}</p>}
        {visible.map(p => <button type="button" key={p.personnelId} disabled={busy} onClick={() => run(() => selectPerson(p))} className={`w-full rounded-lg border p-3 text-left transition ${employee?.personnelId === p.personnelId ? "border-neutral-900 bg-neutral-100" : "hover:bg-neutral-50"}`}><strong className="block text-sm">{p.name}</strong><span className="text-xs text-neutral-500">ID: {p.personnelId} · {p.locationId || "Sin ubicación"}</span></button>)}
      </div>
      {pageCount > 1 && <div className="flex items-center justify-between gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Anterior</Button><span className="text-xs text-neutral-500">{page + 1} / {pageCount}</span><Button size="sm" variant="outline" disabled={page + 1 >= pageCount} onClick={() => setPage(p => p + 1)}>Siguiente</Button></div>}
      <div className="border-t pt-4 space-y-2">
        <label
          htmlFor="employee-barcode"
          className="text-sm font-medium"
        >
          Credencial de empleado · Codigo de barras
        </label>

        <p className="text-xs text-neutral-500">
          Haz clic en el campo y escanea la credencial.
          Si el lector envia Enter, identificaremos
          al empleado automaticamente.
        </p>

        <div className="flex gap-2">
          <Input
            id="employee-barcode"
            value={credential}
            autoComplete="off"
            spellCheck={false}
            placeholder="Escribe el codigo"
            aria-label="Codigo de barras del empleado"
            disabled={busy}
            onChange={e => setCredential(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (!busy && credential.trim()) {
                  void run(identifyByBarcode);
                }
              }
            }}
          />

          <Button
            type="button"
            variant="outline"
            disabled={busy || !credential.trim()}
            onClick={() => run(identifyByBarcode)}
          >
            Identificar
          </Button>
        </div>
      </div>
    </section>
    <section className="space-y-4">
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {message && <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{message}</div>}
      {!employee ? <div className="rounded-xl border bg-white p-10 text-center text-neutral-500">Selecciona un empleado de la lista para ver su contenedor, asignar productos y consultar movimientos.</div> : <>
        <div className="rounded-xl border bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Contenedor personal</p><h2 className="text-xl font-semibold">{employee.name}</h2><p className="text-xs text-neutral-500">{employee.personnelId} · {employee.locationId || "Sin ubicación"}</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-neutral-100 px-3 py-1 text-xs">{assignment.exists ? `Asignado · v${assignment.version ?? 0}` : "Sin asignación"}</span><Button variant="outline" size="sm" disabled={busy} onClick={() => run(() => selectPerson(employee))}>Recargar</Button></div></div>
          <div className="grid gap-2 sm:grid-cols-3"><div className="rounded-lg bg-neutral-50 p-3"><p className="text-xs text-neutral-500">Exclusivas</p><p className="text-2xl font-semibold">{assignment.dedicatedAssetIds?.length || 0}</p></div><div className="rounded-lg bg-neutral-50 p-3"><p className="text-xs text-neutral-500">Genéricas</p><p className="text-2xl font-semibold">{(assignment.genericRequirements || []).reduce((s, g) => s + g.quantity, 0)}</p></div><div className="rounded-lg bg-neutral-50 p-3"><p className="text-xs text-neutral-500">Préstamos pendientes</p><p className="text-2xl font-semibold">{openLoans}</p></div></div>
          {assignment.exists && <div className="space-y-2"><h3 className="font-semibold">Productos asignados</h3><p className="text-xs text-neutral-500">Prendas exclusivas (identificadores de activos)</p><div className="flex flex-wrap gap-2">{assignment.dedicatedAssetIds?.length ? assignment.dedicatedAssetIds.map(id => <span key={id} className="rounded-md border bg-neutral-50 px-2 py-1 text-xs"><AssetNameAndRfid id={id} names={assetNames} /></span>) : <span className="text-sm text-neutral-500">Ninguna</span>}</div><p className="pt-2 text-xs text-neutral-500">Prendas genéricas (tipo y cantidad)</p><div className="flex flex-wrap gap-2">{assignment.genericRequirements?.length ? assignment.genericRequirements.map(g => <span key={g.assetType} className="rounded-md border bg-neutral-50 px-2 py-1 text-xs">{g.assetType} · {g.quantity}</span>) : <span className="text-sm text-neutral-500">Ninguna</span>}</div></div>}
          <div className="flex flex-wrap gap-2"><Button onClick={() => setEditing(e => !e)}>{editing ? "Cerrar formulario" : assignment.exists ? "Editar / asignar productos" : "Crear contenedor / asignar productos"}</Button><Button variant="outline" disabled={busy || !credential.trim()} onClick={() => run(async () => { await call("Employees/LinkCredential", { personnelId: employee.personnelId, credential: credential.trim() }); setMessage("Credencial vinculada."); })}>Vincular credencial ingresada</Button></div>
          {editing && <div className="rounded-lg border p-4 space-y-4"><div><h3 className="font-semibold">Asignar productos a {employee.name}</h3><p className="text-xs text-neutral-500">Puedes combinar prendas exclusivas (RFID fijo) y genéricas (tipo y cantidad).</p></div><div className="space-y-2"><label className="mb-1 block text-sm font-medium">Prendas exclusivas RFID</label><div className="flex gap-2"><Input value={epc} onChange={e => setEpc(e.target.value)} placeholder="Escanea o escribe el EPC" aria-label="Etiqueta RFID" onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (!busy) void run(addExclusive); } }} /><Button variant="outline" disabled={busy || !epc.trim()} onClick={() => run(addExclusive)}>Buscar y agregar</Button></div><p className="text-xs text-neutral-500">Se consulta el activo del cliente y se guarda su ID real. El lector puede introducir el EPC en este campo.</p>
<Button
  type="button"
  variant="outline"
  disabled={busy}
  onClick={() => run(receiveTabletRfids)}
>
  Recibir RFID de lectora
</Button>
{dedicated.map(a => <div key={a.id} className="flex items-center justify-between rounded-md border p-2 text-sm"><span><AssetNameAndRfid id={a.tag} names={assetNames} fallback={a.assetType} /></span><Button variant="outline" size="sm" disabled={busy} onClick={() => setDedicated(old => old.filter(x => x.id !== a.id))}>Quitar</Button></div>)}</div><div className="space-y-2"><label className="text-sm font-medium">Prendas genéricas</label>{generics.map((g, i) => <div key={`${g.assetType}-${i}`} className="flex items-center justify-between rounded-md border p-2 text-sm"><span>{g.assetType}: {g.quantity}</span><Button variant="outline" size="sm" disabled={busy} onClick={() => setGenerics(gs => gs.filter((_, j) => i !== j))}>Quitar</Button></div>)}<div className="flex flex-wrap gap-2"><select className="min-w-36 flex-1 rounded-md border bg-white px-3 py-2 text-sm" aria-label="Tipo real de prenda" value={type} onChange={e => setType(e.target.value)} disabled={catalogLoading || busy}><option value="">{catalogLoading ? "Cargando tipos…" : "Selecciona un tipo existente"}</option>{catalog.map(name => <option key={name} value={name}>{name}</option>)}</select><Input className="w-24" type="number" min="1" max="10000" value={qty} onChange={e => setQty(e.target.value)} /><Button variant="outline" disabled={!catalog.includes(type) || !Number.isSafeInteger(Number(qty)) || Number(qty) < 1 || Number(qty) > 10000} onClick={() => { if (generics.some(g => g.assetType.trim().toLocaleLowerCase("es") === type.trim().toLocaleLowerCase("es"))) { setError("El tipo ya está agregado"); return; } setGenerics(gs => [...gs, { assetType: type.trim(), quantity: Number(qty) }]); setType(""); setQty("1"); }}>Agregar tipo</Button></div></div><Button disabled={busy} onClick={() => run(async () => { if (!window.confirm(`¿Guardar asignación de ${employee.name}?`)) return; const data = await call("Assignments/Save", { expectedVersion: assignment.version ?? 0, assignment: { personnelId: employee.personnelId, dedicatedAssetIds: dedicated.map(a => a.id), genericRequirements: generics } }); setAssignment(prev => ({ ...prev, exists: true, version: data.data?.version ?? (prev.version ?? 0) + 1, dedicatedAssetIds: dedicated.map(a => a.id), genericRequirements: generics })); setEditing(false); setMessage("Asignación guardada correctamente."); })}>Guardar asignación</Button></div>}
        </div>

      </>}
    </section>
  </div>;
}
