import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const BASE_URL = (
  process.env.CLOUD_API_BASE_URL ||
  process.env.NEXT_PUBLIC_CLOUD_API_BASE_URL ||
  "https://cloudapi-prod-9metrcu7.uc.gateway.dev"
).replace(/\/+$/, "");

const API_KEY = process.env.CLOUD_API_API_KEY || process.env.CLOUD_API_KEY || "";
const ALLOWED = new Set([
  "Assignments/Get", "Assignments/Save", "Assignments/Reassign",
  "Employees/Search", "Employees/Identify", "Employees/LinkCredential", "Employees/Create",
  "Deliveries/Validate", "Deliveries/Confirm", "Returns/Confirm",
  "Loans/List", "Loans/Get", "Catalog/Types", "Assets/LookupMany",
  "ScanAssignments/Get",
]);

const clean = (value: unknown) => String(value ?? "").trim();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: parts } = await params;
    const path = parts.join("/");
    if (parts.length !== 2 || !ALLOWED.has(path)) {
      return NextResponse.json({ status: 404, message: "Operacion no permitida" }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const tenantId = clean(req.headers.get("x-tenant-id") || body.tenantId);
    const sessionToken = clean(body.sessionToken || body.auth?.token);
    const idToken = clean(body.idToken);

    if (!tenantId || !/^[a-zA-Z0-9_-]{1,100}$/.test(tenantId)) {
      return NextResponse.json({ status: 400, message: "tenantId invalido" }, { status: 400 });
    }
    if (!sessionToken || !idToken) {
      return NextResponse.json({ status: 401, message: "Falta sesion o token Firebase. Vuelve a iniciar sesion." }, { status: 401 });
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-tenant-id": tenantId,
      Authorization: `Bearer ${idToken}`,
    };
    if (API_KEY) headers["x-api-key"] = API_KEY;

    const upstreamPath = path === "Assets/LookupMany"
      ? "/api/v1/Assets/LookupMany"
      : `/api/v1/${tenantId}/Containers/${path}`;
    const upstream = await fetch(`${BASE_URL}${upstreamPath}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...body, auth: { token: sessionToken } }),
      cache: "no-store",
    });
    const raw = await upstream.text();
    let payload: any;
    try { payload = JSON.parse(raw); } catch { payload = null; }
    const backendStatus = typeof payload?.status === "number" ? payload.status : 0;
    if (!upstream.ok || backendStatus >= 400) {
      const message = typeof payload?.message === "string"
        ? payload.message
        : upstream.status === 404
          ? "Ruta no encontrada en API Gateway o Cloud API"
          : `Error HTTP ${upstream.status} en Containers/${path}`;
      return NextResponse.json({
        status: upstream.ok ? backendStatus : upstream.status,
        code: payload?.code || undefined,
        message,
        // No devolver HTML o encabezados de error internos al navegador.
      }, { status: upstream.ok ? backendStatus : upstream.status });
    }
    return NextResponse.json(payload ?? { status: 502, message: "Respuesta no JSON de la API" }, {
      status: payload ? 200 : 502,
    });
  } catch (error) {
    console.error("[container-employees proxy]", error);
    return NextResponse.json({ status: 502, message: "No se pudo conectar con Cloud API" }, { status: 502 });
  }
}
