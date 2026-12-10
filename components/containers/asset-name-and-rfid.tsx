"use client";

import { useEffect, useMemo, useState } from "react";

export type AssetNames = Record<string, string>;
const cache = new Map<string, string>();
const clean = (value: unknown) => String(value ?? "").trim();
const normalize = (value: string) => value.trim().toUpperCase().replace(/[^0-9A-Z]/g, "");

/** Look up only EPCs from this tenant. Never guess the name from the RFID. */
export function useContainerAssetNames(tenantId: string, rawIds: string[]): AssetNames {
  const signature = useMemo(() => [...new Set(rawIds.map(clean).filter(Boolean))].sort().join("|"), [rawIds.join("|")]);
  const [names, setNames] = useState<AssetNames>({});
  useEffect(() => {
    let cancelled = false;
    const ids = signature ? signature.split("|") : [];
    const current: AssetNames = {};
    const missing: string[] = [];
    for (const id of ids) {
      const cached = cache.get(`${tenantId}|${normalize(id)}`);
      if (cached) current[id] = cached;
      else missing.push(id);
    }
    setNames(current);
    if (!tenantId || !missing.length) return () => { cancelled = true; };

    async function load() {
      const sessionToken = localStorage.getItem("cloudSessionToken") || "";
      const idToken = localStorage.getItem("cloudIdToken") || "";
      if (!sessionToken || !idToken) return;
      for (let i = 0; i < missing.length; i += 30) {
        if (cancelled) return;
        const epcs = missing.slice(i, i + 30);
        try {
          const res = await fetch("/api/container-employees/Assets/LookupMany", {
            method: "POST", cache: "no-store",
            headers: {
              "Content-Type": "application/json",
              "x-session-token": sessionToken,
              "x-tenant-id": tenantId,
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ tenantId, sessionToken, idToken, epcs }),
          });
          const result = await res.json().catch(() => ({}));
          if (!res.ok || Number(result.status ?? 0) >= 400) continue;
          const found = result.found && typeof result.found === "object" ? result.found : {};
          for (const [key, raw] of Object.entries(found)) {
            if (!raw || typeof raw !== "object") continue;
            const a = raw as Record<string, unknown>;
            if (clean(a.tenantId) !== tenantId) continue;
            const name = clean(a.AssetType || a.assetType || a.type || a.Type || a.Name);
            if (!name) continue;
            for (const k of [key, clean(a.id), clean(a.AssetTag), clean(a.tag)]) {
              if (k) cache.set(`${tenantId}|${normalize(k)}`, name);
            }
          }
          if (!cancelled) {
            for (const id of ids) {
              const name = cache.get(`${tenantId}|${normalize(id)}`);
              if (name) current[id] = name;
            }
            setNames({ ...current });
          }
        } catch {
          // Missing catalog metadata must not hide or block an RFID.
        }
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [tenantId, signature]);
  return names;
}

export function AssetNameAndRfid({ id, names, fallback }: {
  id: string; names?: AssetNames; fallback?: string;
}) {
  const name = names?.[id] || fallback || "Prenda sin nombre disponible";
  return <span className="inline-flex min-w-0 flex-col gap-0.5">
    <span className="font-medium text-neutral-800">{name}</span>
    <span className="break-all font-mono text-xs text-neutral-500">RFID: {id}</span>
  </span>;
}
