// components/idlinens/StatusPie.tsx
"use client";

import React, {
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import type {
  UbicacionResumen,
} from "@/components/idlinens/api";

function hashColor(str: string) {
  let h = 0;

  for (
    let i = 0;
    i < str.length;
    i++
  ) {
    h =
      (
        h * 31 +
        str.charCodeAt(i)
      ) >>> 0;
  }

  const hue =
    h % 360;

  return `hsl(${hue} 70% 45%)`;
}

export function StatusPie({
  tenantId,
  data,
}: {
  tenantId: string;
  data: UbicacionResumen[];
}) {
  const router =
    useRouter();

  const [hidden, setHidden] =
    useState<
      Record<string, boolean>
    >({});

  const sorted =
    useMemo(() => {
      return [
        ...(data || []),
      ].sort(
        (a, b) =>
          Number(
            b.count || 0
          ) -
          Number(
            a.count || 0
          )
      );
    }, [data]);

  useEffect(() => {
    setHidden({});
  }, [tenantId, sorted.length]);

  const visibleData =
    useMemo(() => {
      return sorted
        .filter(
          (item) =>
            !hidden[
              item.id
            ]
        )
        .map(
          (item) => ({
            ...item,

            name:
              item.nombre,
          })
        );
    }, [sorted, hidden]);

  const onToggle = (
    id: string
  ) => {
    setHidden(
      (prev) => ({
        ...prev,

        [id]:
          !prev[id],
      })
    );
  };

  const goToDetalle = (
    item?: UbicacionResumen
  ) => {
    if (!item?.id) {
      return;
    }

    const qs =
      new URLSearchParams();

    if (
      item.nombre
    ) {
      qs.set(
        "name",
        item.nombre
      );
    }

    const query =
      qs.toString();

    router.push(
      `/${tenantId}/idlinens/estado/${encodeURIComponent(
        item.id
      )}${
        query
          ? `?${query}`
          : ""
      }`
    );
  };

  return (
    <div className="rounded-lg border bg-white p-4">
      <div className="mb-2 text-base font-semibold">
        Distribución de Prendas por Localidad
      </div>

      <div className="mb-3 max-h-[150px] overflow-y-auto pr-1">
        <div className="flex flex-wrap gap-2 text-sm">
          {sorted.map(
            (item) => {
              const off =
                !!hidden[
                  item.id
                ];

              const color =
                hashColor(
                  item.id
                );

              return (
                <button
                  key={
                    item.id
                  }
                  type="button"
                  onClick={() =>
                    onToggle(
                      item.id
                    )
                  }
                  className={[
                    "inline-flex items-center gap-2 rounded-full border px-2 py-1",
                    off
                      ? "opacity-40"
                      : "",
                  ].join(
                    " "
                  )}
                  title={
                    off
                      ? "Mostrar"
                      : "Ocultar"
                  }
                >
                  <span
                    className="inline-block h-3 w-5 rounded"
                    style={{
                      background:
                        color,
                    }}
                  />

                  <span className="text-neutral-800">
                    {
                      item.nombre
                    }
                  </span>

                  <span className="text-neutral-500">
                    ·{" "}
                    {
                      item.count
                    }
                  </span>
                </button>
              );
            }
          )}
        </div>
      </div>

      <div className="h-[420px]">
        <ResponsiveContainer
          width="100%"
          height="100%"
        >
          <PieChart>
            <Tooltip
              formatter={(
                value,
                _name,
                entry
              ) => {
                const nombre =
                  entry
                    ?.payload
                    ?.nombre ??
                  "Ubicación";

                return [
                  String(
                    value ??
                      0
                  ),
                  nombre,
                ];
              }}
            />

            <Pie
              data={
                visibleData
              }
              dataKey="count"
              nameKey="name"
              outerRadius={
                165
              }
              minAngle={2}
              stroke="#ffffff"
              strokeWidth={
                2
              }
              onClick={(
                entry: any
              ) => {
                const row:
                  | UbicacionResumen
                  | undefined =
                  entry
                    ?.payload ??
                  entry ??
                  undefined;

                goToDetalle(
                  row
                );
              }}
            >
              {visibleData.map(
                (item) => (
                  <Cell
                    key={
                      item.id
                    }
                    fill={hashColor(
                      item.id
                    )}
                  />
                )
              )}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 text-xs text-neutral-500">
        Tip: toca una localidad en la leyenda para ocultarla o mostrarla. También puedes tocar la gráfica para ir al detalle.
      </div>
    </div>
  );
}