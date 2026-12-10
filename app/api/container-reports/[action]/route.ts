import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const BASE_URL =
  process.env.CLOUD_API_BASE_URL ||
  process.env.NEXT_PUBLIC_CLOUD_API_BASE_URL ||
  "https://cloudapi-prod-9metrcu7.uc.gateway.dev";

const API_KEY =
  process.env.CLOUD_API_API_KEY ||
  process.env.CLOUD_API_KEY ||
  "";

const clean = (v: unknown) => String(v ?? "").trim();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ action: string }> }
) {
  try {
    const { action } = await params;

    if (action !== "List" && action !== "Download") {
      return NextResponse.json(
        { message: "Accion no permitida" },
        { status: 404 }
      );
    }

    const body = await req.json().catch(() => ({}));

    const tenantId =
      clean(req.headers.get("x-tenant-id")) ||
      clean(body.tenantId) ||
      clean(req.cookies.get("cloudSelectedTenantId")?.value);

    const sessionToken =
      clean(body.sessionToken) ||
      clean(body.auth?.token);

    const idToken = clean(body.idToken);

    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(tenantId)) {
      return NextResponse.json(
        { message: "Tenant invalido" },
        { status: 400 }
      );
    }

    if (!sessionToken || !idToken) {
      return NextResponse.json(
        { message: "Sesion incompleta" },
        { status: 401 }
      );
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "x-tenant-id": tenantId,
      Authorization: `Bearer ${idToken}`,
    };

    if (API_KEY) headers["x-api-key"] = API_KEY;

    const upstream = await fetch(
      `${BASE_URL}/api/v1/${tenantId}/Containers/Reports/${action}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          auth: { token: sessionToken },
          ...(action === "Download"
            ? {
                reportId: clean(body.reportId),
                mode: body.mode === "view" ? "view" : "download",
              }
            : {}),
        }),
        cache: "no-store",
      }
    );

    const text = await upstream.text();
    let data: unknown;

    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text || "Respuesta no valida" };
    }

    return NextResponse.json(data, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[ContainerReports]", error);

    return NextResponse.json(
      { message: "Error consultando reportes" },
      { status: 500 }
    );
  }
}
