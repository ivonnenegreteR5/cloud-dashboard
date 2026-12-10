"use client";

import React from "react";
import { AssetNameAndRfid, type AssetNames } from "./asset-name-and-rfid";

type ReturnRecord = {
  at?: unknown;
  assetIds?: string[];
  by?: string;
  operationId?: string;
};

export type ContainerEmployeeLoan = {
  loanId: string;
  tenantId?: string;
  personnelId?: string;
  status?: string;
  assetIds?: string[];
  returnedAssetIds?: string[];
  createdAt?: unknown;
  createdBy?: string;
  operationId?: string;
  returns?: ReturnRecord[];
  assets?: Array<{ assetId?: string; id?: string; assetType?: string; type?: string }>;
};

const clean = (value: unknown) => String(value ?? "").trim();

export function loanDate(value: unknown): Date | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "object") {
    const dateValue = value as { seconds?: number; _seconds?: number; toDate?: () => Date };
    if (typeof dateValue.toDate === "function") return dateValue.toDate();
    const seconds = dateValue.seconds ?? dateValue._seconds;
    if (typeof seconds === "number") return new Date(seconds * 1000);
  }
  if (typeof value === "number") return new Date(value < 1e11 ? value * 1000 : value);
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function displayLoanDate(value: unknown): string {
  const date = loanDate(value);
  return date ? date.toLocaleString("es-MX", {
    timeZone: "America/Mexico_City", dateStyle: "medium", timeStyle: "short",
  }) : "Fecha no disponible";
}

export function loanProgress(loan: ContainerEmployeeLoan) {
  const assets = [...new Set((loan.assetIds ?? []).map(clean).filter(Boolean))];
  const returnedIds = new Set((loan.returnedAssetIds ?? []).map(clean));
  for (const record of loan.returns ?? []) {
    for (const id of record.assetIds ?? []) returnedIds.add(clean(id));
  }
  const returned = assets.filter(id => returnedIds.has(id));
  const missing = assets.filter(id => !returnedIds.has(id));
  return { assets, returned, missing };
}

export function EmployeeLoanDetail({
  loan, compact = false, assetNames = {},
}: {
  loan: ContainerEmployeeLoan;
  compact?: boolean;
  assetNames?: AssetNames;
}) {
  const { assets, returned, missing } = loanProgress(loan);
  const isComplete = assets.length > 0 && missing.length === 0;
  const returns = [...(loan.returns ?? [])].sort(
    (a, b) => (loanDate(a.at)?.getTime() ?? 0) - (loanDate(b.at)?.getTime() ?? 0)
  );
  const typeById = new Map((loan.assets ?? []).map(asset => [
    clean(asset.assetId ?? asset.id), clean(asset.assetType ?? asset.type),
  ]));
  const titleFor = (id: string) => `${assetNames[id] || typeById.get(id) || "Prenda sin nombre disponible"} · RFID: ${id}`;
  const progress = assets.length ? Math.round(100 * returned.length / assets.length) : 0;

  return (
    <div className={`space-y-4 ${compact ? "" : "rounded-xl border bg-white p-4 sm:p-5"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold">{isComplete ? "Devolución completa" : "Seguimiento de devolución"}</h4>
          <p className="text-xs text-neutral-500">Préstamo {loan.loanId.slice(0, 12)}…</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${isComplete ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>
          {isComplete ? "Completo" : `${missing.length} pendiente${missing.length === 1 ? "" : "s"}`}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {([
          ["Entregadas", assets.length], ["Devueltas", returned.length], ["Pendientes", missing.length],
        ] as const).map(([label, count]) => (
          <div key={label} className="rounded-lg bg-neutral-50 p-3">
            <p className="text-xs text-neutral-500">{label}</p>
            <p className="text-xl font-semibold">{count}</p>
          </div>
        ))}
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-neutral-200" aria-label={`${returned.length} de ${assets.length} prendas devueltas`}>
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold">Estado de cada prenda</p>
        {assets.map(id => {
          const wasReturned = returned.includes(id);
          return (
            <div key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
              <AssetNameAndRfid id={id} names={assetNames} fallback={typeById.get(id)} />
              <span className={`shrink-0 rounded-full px-2 py-1 text-xs ${wasReturned ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>
                {wasReturned ? "Devuelta" : "Pendiente de regreso"}
              </span>
            </div>
          );
        })}
        {!assets.length && <p className="text-sm text-neutral-500">Este préstamo no informa prendas.</p>}
      </div>
      <div className="space-y-3 border-t pt-4">
        <p className="text-sm font-semibold">Actividad del préstamo</p>
        <div className="border-l-2 border-neutral-200 pl-4">
          <p className="text-sm font-medium">Salida · {displayLoanDate(loan.createdAt)}</p>
          <p className="mt-1 text-xs text-neutral-600">{assets.length} prenda(s) entregada(s)</p>
          {assets.length > 0 && <p className="mt-1 break-words text-xs text-neutral-500">{assets.map(titleFor).join(" · ")}</p>}
        </div>
        {returns.map((record, index) => (
          <div key={`${clean(record.operationId)}-${index}`} className="border-l-2 border-emerald-400 pl-4">
            <p className="text-sm font-medium">Entrada {missing.length ? "parcial" : "registrada"} · {displayLoanDate(record.at)}</p>
            <p className="mt-1 text-xs text-neutral-600">{(record.assetIds ?? []).length} prenda(s) recibida(s)</p>
            <p className="mt-1 break-words text-xs text-neutral-500">{(record.assetIds ?? []).map(titleFor).join(" · ") || "Sin detalle de EPC"}</p>
          </div>
        ))}
        {missing.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm font-semibold text-amber-900">Pendiente de regresar</p>
            {missing.map(id => <p key={id} className="mt-1 break-all font-mono text-xs text-amber-900">{titleFor(id)}</p>)}
          </div>
        )}
      </div>
    </div>
  );
}
