// lib/inventory-api.ts
"use client";

export type InventoryUser = { uid?: string | null; email?: string | null; name?: string | null; displayName?: string | null };
export type InventoryAssetPreview = {
  _id?: string;
  tag?: string;
  name?: string | null;
  type?: string | null;
  location?: string | null;
  raw?: Record<string, unknown>;
};
export type InventoryItem = {
  id: string;
  name: string;
  tenantId?: string;
  status: "open" | "closed";
  result?: "complete" | "incomplete" | null;
  scopeType?: "location" | "custom" | "combined";
  locationId?: string | null;
  subLocationIds?: string[] | null;
  fieldKey?: string | null;
  fieldLabel?: string | null;
  fieldValue?: string | null;
  expectedTotal: number;
  foundTotal: number;
  readTotal: number;
  missingTotal: number;
  extraTotal: number;
  duplicateTotal: number;
  progressText?: string;
  canClose?: boolean;
  expectedTags?: string[];
  missingTags?: string[];
  expectedAssetsPreview?: InventoryAssetPreview[];
  createdAt?: number;
  createdAtIso?: string;
  updatedAt?: number;
  closedAt?: number;
  closedAtIso?: string;
  createdBy?: InventoryUser;
  closedBy?: InventoryUser;
  report?: { filename?: string; storagePath?: string; signedUrl?: string; bytes?: number };
};
export type InventoryRead = {
  id: string;
  tag?: string;
  source?: string;
  status?: "found" | "extra" | "duplicate" | string;
  readAt?: number;
  readAtIso?: string;
  user?: InventoryUser;
};
export type InventoryDetailResponse = { status: number; inventory: InventoryItem; reads: InventoryRead[] };
export type InventoryLocation = { id: string; name: string; parentId: string | null };
export type InventoryDashboardTotals = {
  openTotal: number;
  closedTotal: number;
  readsTotal: number;
  differencesTotal: number;
  missingTotal: number;
  extraTotal: number;
};
export type InventoryDashboardData = {
  openItems: InventoryItem[];
  closedItems: InventoryItem[];
  recentItems: InventoryItem[];
  referenceInventory: InventoryItem | null;
  totals: InventoryDashboardTotals;
};

export class InventoryApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "InventoryApiError";
  }
}

export function inventoryCount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function inventoryTimestamp(item: InventoryItem): number {
  const raw = item.closedAtIso || item.closedAt || item.updatedAt || item.createdAtIso || item.createdAt;
  if (!raw) return 0;
  if (typeof raw === "number") return raw < 1e12 ? raw * 1000 : raw;
  const parsed = Date.parse(String(raw));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function sortInventories(items: InventoryItem[]): InventoryItem[] {
  return [...items].sort((a, b) => inventoryTimestamp(b) - inventoryTimestamp(a));
}

export function inventoryDate(value?: string | number | null): string {
  if (!value) return "-";
  const date = new Date(typeof value === "number" && value < 1e12 ? value * 1000 : value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("es-MX", {
    timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

export function inventoryLocation(item: InventoryItem): string {
  const locationId = String(item.locationId || "").trim();
  const fieldValue = String(item.fieldValue || "").trim();
  const fieldLabel = String(item.fieldLabel || item.fieldKey || "Campo").trim();
  if (item.scopeType === "location" || (locationId && !fieldValue)) return locationId || "Sin ubicación";
  if (item.scopeType === "combined") return [locationId, fieldValue ? `${fieldLabel}: ${fieldValue}` : ""].filter(Boolean).join(" · ");
  if (fieldValue) return `${fieldLabel}: ${fieldValue}`;
  return locationId || "Sin ubicación";
}

export function inventoryPdfUrl(item: InventoryItem): string | null {
  const url = String(item.report?.signedUrl || "").trim();
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.href : null;
  } catch { return null; }
}

function getAuthTokens() {
  if (typeof window === "undefined") return { sessionToken: "", idToken: "" };
  return {
    sessionToken: String(localStorage.getItem("cloudSessionToken") || "").trim(),
    idToken: String(localStorage.getItem("cloudIdToken") || "").trim(),
  };
}

async function parseInventoryResponse(resp: Response): Promise<any> {
  const txt = await resp.text().catch(() => "");
  let data: any;
  try { data = txt ? JSON.parse(txt) : null; } catch { data = { message: txt }; }
  if (!resp.ok || Number(data?.status || 0) >= 400) {
    const detail = typeof data?.details === "string" ? data.details : data?.details?.message;
    const status = Number(data?.status || resp.status);
    throw new InventoryApiError(String(detail || data?.message || `Error de inventario (${resp.status})`), status);
  }
  return data;
}

async function inventoryPost<T>(tenantId: string, path: string, body: Record<string, unknown> = {}): Promise<T> {
  const { sessionToken, idToken } = getAuthTokens();
  if (!sessionToken || !idToken) throw new Error("Sesión incompleta. Inicia sesión nuevamente.");
  const resp = await fetch(`/api/inventory/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json", "x-tenant-id": String(tenantId || "").trim(),
      Authorization: `Bearer ${idToken}`,
    },
    credentials: "include",
    body: JSON.stringify({ tenantId, sessionToken, idToken, ...body }),
    cache: "no-store",
  });
  return await parseInventoryResponse(resp) as T;
}

type InventoryListResponse = { status: number; tenantId: string; total: number; items: InventoryItem[] };
export function getOpenInventories(tenantId: string) { return inventoryPost<InventoryListResponse>(tenantId, "Open"); }
export function getInventoryHistory(tenantId: string) { return inventoryPost<InventoryListResponse>(tenantId, "History"); }

// Detail consulta un ID directamente: no depende del limite de 100 inventarios abiertos/historicos.
export function getInventoryDetail(tenantId: string, inventoryId: string) {
  return inventoryPost<InventoryDetailResponse>(tenantId, "Detail", { inventoryId });
}
export async function getInventoryById(tenantId: string, inventoryId: string) {
  return (await getInventoryDetail(tenantId, inventoryId)).inventory;
}
export function createInventoryByLocation(tenantId: string, locationId: string, name: string) {
  return inventoryPost<{ status: number; inventory: InventoryItem }>(tenantId, "Create", {
    scopeType: "location", locationId, name,
  });
}
export function registerInventoryManualRead(tenantId: string, inventoryId: string, tag: string) {
  return inventoryPost<{ status: number; readStatus: string; inventory: InventoryItem }>(tenantId, "Read", {
    inventoryId, tag, source: "manual",
  });
}
export function closeInventory(tenantId: string, inventoryId: string, force = false) {
  return inventoryPost<{ status: number; inventory: InventoryItem }>(tenantId, "Close", { inventoryId, force });
}
export function deleteOpenInventory(tenantId: string, inventoryId: string) {
  return inventoryPost<{ status: number; deleted: { inventoryId: string; readsDeleted: number } }>(tenantId, "Delete", { inventoryId });
}

export async function getInventoryLocations(tenantId: string): Promise<InventoryLocation[]> {
  const { sessionToken, idToken } = getAuthTokens();
  if (!sessionToken || !idToken) throw new Error("Sesión incompleta. Inicia sesión nuevamente.");
  const resp = await fetch("/api/cloud/locations/list", {
    method: "POST",
    headers: {
      "Content-Type": "application/json", "x-tenant-id": tenantId,
      "x-session-token": sessionToken, Authorization: `Bearer ${idToken}`,
    },
    credentials: "include", cache: "no-store", body: JSON.stringify({ limit: 500 }),
  });
  const data = await parseInventoryResponse(resp);
  const source = Array.isArray(data?.items) ? data.items : Array.isArray(data?.locations) ? data.locations : [];
  const normalized: InventoryLocation[] = source.map((raw: any) => {
    const item = raw?.raw || raw || {};
    const id = String(raw?.id || item.id || item._id || item.location_id || "").trim();
    const name = String(raw?.name || item.Name || item.name || item.label || item.Description || id).trim();
    const parentId = String(raw?.parentId || item.parentId || item.parent || "").trim() || null;
    const active = item.active ?? item.Active ?? true;
    return { id, name, parentId, active };
  }).filter((x: any) => x.id && x.active !== false)
    .map(({ id, name, parentId }: InventoryLocation) => ({ id, name, parentId }));
  return normalized.sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
}

// Se suman solo conteos abiertos, no inventarios historicos con activos repetidos.
export async function getInventoryDashboardData(tenantId: string): Promise<InventoryDashboardData> {
  const [openRes, historyRes] = await Promise.all([getOpenInventories(tenantId), getInventoryHistory(tenantId)]);
  const openItems = sortInventories(openRes.items || []);
  const closedItems = sortInventories(historyRes.items || []);
  const recentItems = sortInventories([...openItems, ...closedItems]).slice(0, 5);
  const referenceInventory = openItems[0] || closedItems[0] || null;
  const readsTotal = openItems.reduce((sum, item) => sum + inventoryCount(item.readTotal), 0);
  const missingTotal = openItems.reduce((sum, item) => sum + inventoryCount(item.missingTotal), 0);
  const extraTotal = openItems.reduce((sum, item) => sum + inventoryCount(item.extraTotal), 0);
  return { openItems, closedItems, recentItems, referenceInventory,
    totals: { openTotal: openItems.length, closedTotal: closedItems.length, readsTotal, missingTotal,
      extraTotal, differencesTotal: missingTotal + extraTotal },
  };
}
