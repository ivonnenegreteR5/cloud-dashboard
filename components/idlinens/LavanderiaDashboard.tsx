// components/idlinens/LavanderiaDashboard.tsx
"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useRouter } from "next/navigation";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

import {
  fetchLaundryResumen,
  fetchLaundryDetallePage,
  type LaundryLocationResumen,
  type DetalleRow,
  type TipoResumen,
} from "@/components/idlinens/api";

import { LavanderiaTable } from "@/components/idlinens/LavanderiaTable";

function cx(
  ...classes: Array<
    string |
    false |
    undefined |
    null
  >
) {
  return classes
    .filter(Boolean)
    .join(" ");
}

function toNum(v: any): number {
  const n = Number(v);

  return Number.isFinite(n)
    ? n
    : 0;
}

function avg(nums: number[]) {
  if (!nums.length) {
    return 0;
  }

  const s =
    nums.reduce(
      (a, b) =>
        a + b,
      0
    );

  return s / nums.length;
}

function parseDateValue(
  s: string
): number {
  const t =
    String(
      s || ""
    ).trim();

  if (!t) {
    return 0;
  }

  const iso =
    Date.parse(t);

  if (
    Number.isFinite(
      iso
    )
  ) {
    return iso;
  }

  const m =
    t.match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})/
    );

  if (m) {
    const dd =
      Number(m[1]);

    const mm =
      Number(m[2]);

    const yy =
      Number(m[3]);

    const d =
      new Date(
        Date.UTC(
          yy,
          mm - 1,
          dd
        )
      );

    return d.getTime();
  }

  return 0;
}

type AvgRow = {
  tipo: string;
  avgDias: number;
};

export function LavanderiaDashboard({
  tenantId,
}: {
  tenantId: string;
}) {
  const router =
    useRouter();

  const tableRef =
    useRef<HTMLDivElement | null>(
      null
    );

  const [
    loadingTipos,
    setLoadingTipos,
  ] =
    useState(true);

  const [
    tipos,
    setTipos,
  ] =
    useState<TipoResumen[]>(
      []
    );

  const [
    locations,
    setLocations,
  ] =
    useState<
      LaundryLocationResumen[]
    >([]);

  const [
    err,
    setErr,
  ] =
    useState<
      string | null
    >(null);

  const [
    selectedTipo,
    setSelectedTipo,
  ] =
    useState("");

  const [
    selectedLocationId,
    setSelectedLocationId,
  ] =
    useState("");

  const [
    selectedLocationName,
    setSelectedLocationName,
  ] =
    useState("");

  const [
    rows,
    setRows,
  ] =
    useState<
      DetalleRow[]
    >([]);

  const [
    baseRows,
    setBaseRows,
  ] =
    useState<
      DetalleRow[]
    >([]);

  const [
    total,
    setTotal,
  ] =
    useState(0);

  const [
    loadingRows,
    setLoadingRows,
  ] =
    useState(false);

  const [
    loadingMore,
    setLoadingMore,
  ] =
    useState(false);

  const [
    pageSize,
    setPageSize,
  ] =
    useState(10);

  const [
    visibleLocalRows,
    setVisibleLocalRows,
  ] =
    useState(10);

  const [
    avgData,
    setAvgData,
  ] =
    useState<
      AvgRow[]
    >([]);

  const [
    loadingAvg,
    setLoadingAvg,
  ] =
    useState(false);

  const visibleRows =
    rows.slice(
      0,
      visibleLocalRows
    );

  const canLoadMore =
    useMemo(() => {
      return (
        visibleLocalRows <
        rows.length
      );
    }, [
      visibleLocalRows,
      rows.length,
    ]);

  const selectedLabel =
    useMemo(() => {
      if (
        selectedLocationName
      ) {
        return `Lavandería: ${selectedLocationName}`;
      }

      if (selectedTipo) {
        return `Tipo: ${selectedTipo}`;
      }

      return "Lista de Blancos en Lavandería";
    }, [
      selectedLocationName,
      selectedTipo,
    ]);

  function scrollToTable() {
    requestAnimationFrame(
      () => {
        tableRef.current
          ?.scrollIntoView({
            behavior:
              "smooth",
            block:
              "start",
          });
      }
    );
  }

  // =====================================================
  // RESUMEN GENERAL
  // Tipos + lavanderías
  // =====================================================

  useEffect(() => {
    let alive = true;

    async function loadResumen() {
      try {
        setLoadingTipos(
          true
        );

        setErr(null);

        setTipos([]);

        setLocations([]);

        setAvgData([]);

        const resumen =
          await fetchLaundryResumen(
            tenantId
          );

        if (!alive) {
          return;
        }

        setTipos(
          resumen.tipos
        );

        setLocations(
          resumen.locations
        );
      } catch (
        e: any
      ) {
        if (!alive) {
          return;
        }

        setErr(
          e?.message ||
            "Error cargando inventario en lavandería"
        );
      } finally {
        if (!alive) {
          return;
        }

        setLoadingTipos(
          false
        );
      }
    }

    loadResumen();

    return () => {
      alive = false;
    };
  }, [tenantId]);

  // =====================================================
  // PROMEDIO DE DÍAS POR TIPO
  // =====================================================

  useEffect(() => {
    let alive = true;

    async function loadAvg() {
      try {
        setLoadingAvg(
          true
        );

        setErr(null);

        const topForAvg =
          tipos.slice(
            0,
            18
          );

        const avgRows =
          await Promise.all(
            topForAvg.map(
              async (x) => {
                const page =
                  await fetchLaundryDetallePage(
                    tenantId,
                    {
                      tipo:
                        x.rawTipo ||
                        x.tipo,
                      limit:
                        300,
                      skip:
                        0,
                    }
                  );

                const dias =
                  page.rows
                    .map(
                      (r) =>
                        toNum(
                          r.diasLavanderia
                        )
                    )
                    .filter(
                      (n) =>
                        n >= 0
                    );

                return {
                  tipo:
                    x.tipo,
                  avgDias:
                    avg(
                      dias
                    ),
                };
              }
            )
          );

        if (!alive) {
          return;
        }

        setAvgData(
          avgRows
            .map(
              (r) => ({
                ...r,
                avgDias:
                  Number(
                    r.avgDias.toFixed(
                      2
                    )
                  ),
              })
            )
            .sort(
              (
                a,
                b
              ) =>
                b.avgDias -
                a.avgDias
            )
        );
      } catch (
        e: any
      ) {
        if (!alive) {
          return;
        }

        setErr(
          e?.message ||
            "Error calculando promedio"
        );
      } finally {
        if (!alive) {
          return;
        }

        setLoadingAvg(
          false
        );
      }
    }

    if (
      tipos.length
    ) {
      loadAvg();
    } else {
      setAvgData([]);
    }

    return () => {
      alive = false;
    };
  }, [
    tipos,
    tenantId,
  ]);

  // =====================================================
  // TABLA INICIAL
  // Conservamos comportamiento actual:
  // muestra prendas recientes de los primeros tipos.
  // =====================================================

  useEffect(() => {
    let alive = true;

    async function loadTableSeed() {
      try {
        setLoadingRows(
          true
        );

        setErr(null);

        const seedTipos =
          tipos.slice(
            0,
            8
          );

        if (
          !seedTipos.length
        ) {
          setBaseRows(
            []
          );

          setRows(
            []
          );

          setTotal(
            0
          );

          return;
        }

        const pages =
          await Promise.all(
            seedTipos.map(
              (x) =>
                fetchLaundryDetallePage(
                  tenantId,
                  {
                    tipo:
                      x.rawTipo ||
                      x.tipo,
                    limit:
                      40,
                    skip:
                      0,
                  }
                ).catch(
                  () => ({
                    rows:
                      [] as DetalleRow[],
                    total:
                      0,
                    limit:
                      40,
                    skip:
                      0,
                  })
                )
            )
          );

        if (!alive) {
          return;
        }

        const merged =
          pages.flatMap(
            (p) =>
              p.rows
          );

        merged.sort(
          (
            a,
            b
          ) =>
            parseDateValue(
              b.vistoUltimaVez
            ) -
            parseDateValue(
              a.vistoUltimaVez
            )
        );

        setBaseRows(
          merged
        );

        setRows(
          merged
        );

        setTotal(
          merged.length
        );

        setSelectedTipo(
          ""
        );

        setSelectedLocationId(
          ""
        );

        setSelectedLocationName(
          ""
        );

        setVisibleLocalRows(
          pageSize
        );
      } catch (
        e: any
      ) {
        if (!alive) {
          return;
        }

        setErr(
          e?.message ||
            "Error cargando tabla"
        );
      } finally {
        if (!alive) {
          return;
        }

        setLoadingRows(
          false
        );
      }
    }

    if (
      tipos.length
    ) {
      loadTableSeed();
    }

    return () => {
      alive = false;
    };
  }, [
    tipos,
    tenantId,
  ]);

  // =====================================================
  // CLICK EN TIPO
  // Todas las prendas de ese tipo
  // en todas las lavanderías configuradas.
  // =====================================================

  async function loadTipo(
    tipo: string,
    customPageSize =
      pageSize
  ) {
    setSelectedTipo(
      tipo
    );

    setSelectedLocationId(
      ""
    );

    setSelectedLocationName(
      ""
    );

    setRows([]);

    setTotal(0);

    setVisibleLocalRows(
      customPageSize
    );

    setErr(null);

    setLoadingRows(
      true
    );

    try {
      const refTipo =
        tipos.find(
          (x) =>
            x.tipo ===
            tipo
        );

      const tipoQuery =
        refTipo?.rawTipo ||
        refTipo?.tipo ||
        tipo;

      const firstPage =
        await fetchLaundryDetallePage(
          tenantId,
          {
            tipo:
              tipoQuery,
            limit:
              customPageSize,
            skip:
              0,
          }
        );

      const totalReal =
        firstPage.total ||
        firstPage.rows
          .length;

      const allPage =
        await fetchLaundryDetallePage(
          tenantId,
          {
            tipo:
              tipoQuery,
            limit:
              totalReal,
            skip:
              0,
          }
        );

      setRows(
        allPage.rows
      );

      setTotal(
        totalReal
      );

      setVisibleLocalRows(
        customPageSize
      );

      scrollToTable();
    } catch (
      e: any
    ) {
      setErr(
        String(
          e?.message ||
            e
        )
      );
    } finally {
      setLoadingRows(
        false
      );
    }
  }

  // =====================================================
  // CLICK EN UNA LAVANDERÍA
  // Todas las prendas físicas de esa ubicación.
  // =====================================================

  async function loadLocation(
    location:
      LaundryLocationResumen,
    customPageSize =
      pageSize
  ) {
    if (
      !location
        ?.locationId
    ) {
      return;
    }

    setSelectedTipo(
      ""
    );

    setSelectedLocationId(
      location.locationId
    );

    setSelectedLocationName(
      location.name ||
        location.locationId
    );

    setRows([]);

    setTotal(0);

    setVisibleLocalRows(
      customPageSize
    );

    setErr(null);

    setLoadingRows(
      true
    );

    try {
      const firstPage =
        await fetchLaundryDetallePage(
          tenantId,
          {
            locationId:
              location.locationId,
            limit:
              customPageSize,
            skip:
              0,
          }
        );

      const totalReal =
        firstPage.total ||
        firstPage.rows
          .length;

      const allPage =
        await fetchLaundryDetallePage(
          tenantId,
          {
            locationId:
              location.locationId,
            limit:
              totalReal,
            skip:
              0,
          }
        );

      setRows(
        allPage.rows
      );

      setTotal(
        totalReal
      );

      setVisibleLocalRows(
        customPageSize
      );

      scrollToTable();
    } catch (
      e: any
    ) {
      setErr(
        String(
          e?.message ||
            e
        )
      );
    } finally {
      setLoadingRows(
        false
      );
    }
  }

  async function loadMore() {
    if (
      loadingMore ||
      !canLoadMore
    ) {
      return;
    }

    setLoadingMore(
      true
    );

    try {
      setVisibleLocalRows(
        (prev) =>
          Math.min(
            prev +
              pageSize,
            rows.length
          )
      );
    } finally {
      setLoadingMore(
        false
      );
    }
  }

  function handleChangePageSize(
    value: number
  ) {
    setPageSize(
      value
    );

    setVisibleLocalRows(
      value
    );
  }

  function quitarFiltro() {
    setSelectedTipo(
      ""
    );

    setSelectedLocationId(
      ""
    );

    setSelectedLocationName(
      ""
    );

    setRows(
      baseRows
    );

    setTotal(
      baseRows.length
    );

    setVisibleLocalRows(
      pageSize
    );
  }

  const hasFilter =
    Boolean(
      selectedTipo ||
        selectedLocationId
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm text-neutral-600">
        <button
          type="button"
          onClick={() =>
            router.push(
              "./"
            )
          }
          className="rounded-md px-1 py-0.5 hover:bg-neutral-100 focus:outline-none focus-visible:outline-none"
        >
          Inventario en Lavandería
        </button>

        <span>›</span>

        <span className="text-neutral-900">
          {selectedLabel}
        </span>
      </div>

      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Error: {err}
        </div>
      )}

      <div
        ref={tableRef}
        className="min-w-0 w-full max-w-full overflow-hidden rounded-lg border bg-white p-4"
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <div className="text-base font-semibold">
            {selectedLocationName
              ? `Lista de Blancos en ${selectedLocationName}`
              : selectedTipo
                ? `Lista de ${selectedTipo} en Lavandería`
                : "Lista de Blancos en Lavandería"}
          </div>

          <div className="flex items-center gap-2">
            {hasFilter && (
              <button
                type="button"
                onClick={
                  quitarFiltro
                }
                className="rounded-md border px-2 py-1 text-sm hover:bg-neutral-50"
              >
                Quitar filtro
              </button>
            )}
          </div>
        </div>

        {loadingRows ? (
          <div className="p-6 text-sm text-neutral-600">
            Cargando tabla…
          </div>
        ) : (
          <>
            <LavanderiaTable
              rows={
                visibleRows
              }
              exportRows={
                rows
              }
              totalRows={
                total ||
                rows.length
              }
            />

            <div className="mt-3 flex items-center justify-between">
              <div>
                <select
                  value={
                    pageSize
                  }
                  onChange={(
                    e
                  ) =>
                    handleChangePageSize(
                      Number(
                        e.target
                          .value
                      )
                    )
                  }
                  className="rounded-md border px-2 py-1 text-sm"
                >
                  <option
                    value={
                      10
                    }
                  >
                    Mostrar de 10 en 10
                  </option>

                  <option
                    value={
                      50
                    }
                  >
                    Mostrar de 50 en 50
                  </option>

                  <option
                    value={
                      100
                    }
                  >
                    Mostrar de 100 en 100
                  </option>

                  <option
                    value={
                      500
                    }
                  >
                    Mostrar de 500 en 500
                  </option>
                </select>
              </div>

              <button
                type="button"
                onClick={
                  loadMore
                }
                disabled={
                  !canLoadMore ||
                  loadingMore
                }
                className="rounded-md border px-3 py-2 text-sm disabled:opacity-50 hover:bg-neutral-50"
              >
                {loadingMore
                  ? "Cargando…"
                  : canLoadMore
                    ? "Cargar más"
                    : "Fin"}
              </button>
            </div>
          </>
        )}
      </div>

      <div
        className={cx(
          "grid grid-cols-1 gap-4 xl:grid-cols-3",
          "items-start"
        )}
      >
        {/* =================================================
            1. TOTAL POR TIPO
        ================================================= */}

        <div className="rounded-lg border bg-white p-4">
          <div className="mb-2 text-base font-semibold">
            Blancos por Categoría en Lavandería
          </div>

          {loadingTipos ? (
            <div className="p-6 text-sm text-neutral-600">
              Cargando…
            </div>
          ) : (
            <div className="h-[360px]">
              <ResponsiveContainer
                width="100%"
                height="100%"
              >
                <BarChart
                  data={
                    tipos
                  }
                  margin={{
                    top:
                      10,
                    right:
                      10,
                    left:
                      10,
                    bottom:
                      60,
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" />

                  <XAxis
                    dataKey="tipo"
                    interval={
                      0
                    }
                    angle={
                      -45
                    }
                    textAnchor="end"
                    height={
                      70
                    }
                    tick={{
                      fontSize:
                        11,
                    }}
                  />

                  <YAxis />

                  <Tooltip />

                  <Bar
                    dataKey="count"
                    minPointSize={
                      4
                    }
                    className="cursor-pointer"
                    onClick={(
                      payload: any
                    ) => {
                      const row =
                        payload
                          ?.payload ??
                        payload;

                      const tipo =
                        row?.tipo as
                          | string
                          | undefined;

                      if (
                        !tipo
                      ) {
                        return;
                      }

                      loadTipo(
                        tipo
                      );
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="mt-2 text-xs text-neutral-500">
            Toca una barra para ver todas las prendas de esa categoría en lavandería.
          </div>
        </div>

        {/* =================================================
            2. NUEVA GRÁFICA:
            TOTAL POR LAVANDERÍA
        ================================================= */}

        <div className="rounded-lg border bg-white p-4">
          <div className="mb-2 text-base font-semibold">
            Total por Lavandería
          </div>

          {loadingTipos ? (
            <div className="p-6 text-sm text-neutral-600">
              Cargando…
            </div>
          ) : locations.length ? (
            <div className="h-[360px]">
              <ResponsiveContainer
                width="100%"
                height="100%"
              >
                <BarChart
                  data={
                    locations
                  }
                  margin={{
                    top:
                      10,
                    right:
                      10,
                    left:
                      10,
                    bottom:
                      70,
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" />

                  <XAxis
                    dataKey="name"
                    interval={
                      0
                    }
                    angle={
                      -45
                    }
                    textAnchor="end"
                    height={
                      85
                    }
                    tick={{
                      fontSize:
                        11,
                    }}
                  />

                  <YAxis />

                  <Tooltip
                    formatter={(
                      value
                    ) => [
                      String(
                        value ??
                          0
                      ),
                      "Prendas",
                    ]}
                  />

                  <Bar
                    dataKey="count"
                    minPointSize={
                      4
                    }
                    className="cursor-pointer"
                    onClick={(
                      payload: any
                    ) => {
                      const row =
                        (
                          payload
                            ?.payload ??
                          payload
                        ) as
                          | LaundryLocationResumen
                          | undefined;

                      if (
                        !row
                          ?.locationId
                      ) {
                        return;
                      }

                      loadLocation(
                        row
                      );
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="p-6 text-sm text-neutral-500">
              No hay ubicaciones configuradas como lavandería.
            </div>
          )}

          <div className="mt-2 text-xs text-neutral-500">
            Toca una barra para ver todas las prendas que están en esa lavandería.
          </div>
        </div>

        {/* =================================================
            3. PROMEDIO DE DÍAS
        ================================================= */}

        <div className="rounded-lg border bg-white p-4">
          <div className="mb-2 text-base font-semibold">
            Promedio de Días en Lavandería
          </div>

          {loadingAvg ? (
            <div className="p-6 text-sm text-neutral-600">
              Calculando…
            </div>
          ) : (
            <div className="h-[360px]">
              <ResponsiveContainer
                width="100%"
                height="100%"
              >
                <BarChart
                  data={
                    avgData
                  }
                  margin={{
                    top:
                      10,
                    right:
                      10,
                    left:
                      10,
                    bottom:
                      60,
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" />

                  <XAxis
                    dataKey="tipo"
                    interval={
                      0
                    }
                    angle={
                      -45
                    }
                    textAnchor="end"
                    height={
                      70
                    }
                    tick={{
                      fontSize:
                        11,
                    }}
                  />

                  <YAxis />

                  <Tooltip
                    formatter={(
                      value
                    ) => [
                      `${value}`,
                      "Días",
                    ]}
                  />

                  <Bar
                    dataKey="avgDias"
                    minPointSize={
                      3
                    }
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="mt-2 text-xs text-neutral-500">
            Calculado con las prendas que actualmente forman parte del inventario configurado como lavandería.
          </div>
        </div>
      </div>
    </div>
  );
}