"use client";

import { useCallback, useEffect, useState } from "react";

type Report = {
  id: string;
  fecha: string;
  filename: string;
  bytes: number;
  status: string;
};

export function ContainerReportsPanel({
  tenantId,
}: {
  tenantId: string;
}) {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedDate, setSelectedDate] = useState("");

  const call = useCallback(async (
    action: "List" | "Download",
    reportId?: string,
    mode: "view" | "download" = "download"
  ) => {
    const sessionToken = localStorage.getItem("cloudSessionToken") || "";
    const idToken = localStorage.getItem("cloudIdToken") || "";

    const response = await fetch(
      `/api/container-reports/${action}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
        },
        body: JSON.stringify({
          tenantId,
          sessionToken,
          idToken,
          ...(reportId ? { reportId, mode } : {}),
        }),
      }
    );

    const data = await response.json();

    if (!response.ok || data.status >= 400) {
      throw new Error(data.message || "Error consultando reportes");
    }

    return data;
  }, [tenantId]);

  const loadReports = useCallback(async () => {
    if (!tenantId) return;

    setLoading(true);
    setError("");

    try {
      const data = await call("List");
      setReports(Array.isArray(data.reports) ? data.reports : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de conexión");
    } finally {
      setLoading(false);
    }
  }, [tenantId, call]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  async function openReport(reportId: string, mode: "view" | "download") {
    setError("");

    const preview = mode === "view"
      ? window.open("about:blank", "_blank")
      : null;

    try {
      const data = await call("Download", reportId, mode);

      if (!data.url) throw new Error("El PDF no está disponible");

      if (mode === "view") {
        if (!preview) {
          throw new Error("Permite las ventanas emergentes para ver el PDF");
        }
        preview.opener = null;
        preview.location.replace(data.url);
      } else {
        window.location.assign(data.url);
      }
    } catch (err) {
      preview?.close();
      setError(err instanceof Error ? err.message : "Error abriendo PDF");
    }
  }

  const filtered = reports.filter(
    (report) => !selectedDate || report.fecha === selectedDate
  );

  return (
    <section className="rounded-xl border bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Reportes de Contenedores</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Consulta y descarga los reportes diarios generados.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadReports()}
          disabled={loading}
          className="rounded-lg border px-4 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
        >
          {loading ? "Actualizando..." : "Actualizar"}
        </button>
      </div>

      <div className="my-5">
        <label className="block text-sm font-medium">Filtrar por fecha</label>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="mt-1 rounded-lg border px-3 py-2 text-sm"
        />
      </div>

      {error && (
        <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>
      )}

      {!loading && filtered.length === 0 && !error && (
        <p className="rounded-lg bg-neutral-50 p-5 text-sm text-neutral-500">
          No hay reportes disponibles para esta fecha.
        </p>
      )}

      {filtered.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-neutral-50">
              <tr>
                <th className="p-3">Fecha</th>
                <th className="p-3">Archivo</th>
                <th className="p-3">Estado</th>
                <th className="p-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((report) => (
                <tr key={report.id} className="border-b">
                  <td className="p-3">{report.fecha}</td>
                  <td className="p-3">{report.filename}</td>
                  <td className="p-3">
                    {report.status === "generated" ? "Disponible" : report.status}
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      disabled={report.status !== "generated"}
                      onClick={() => void openReport(report.id, "view")}
                      className="mr-4 text-blue-700 hover:underline disabled:opacity-40"
                    >
                      Ver PDF
                    </button>
                    <button
                      type="button"
                      disabled={report.status !== "generated"}
                      onClick={() => void openReport(report.id, "download")}
                      className="text-blue-700 hover:underline disabled:opacity-40"
                    >
                      Descargar PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
