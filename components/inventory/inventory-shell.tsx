// components/inventory/inventory-shell.tsx
"use client";

import { type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

type InventoryShellProps = {
  tenantId: string;
  title?: string;
  children: ReactNode;
};

export function InventoryShell({ tenantId, title = "Inventario físico", children }: InventoryShellProps) {
  const router = useRouter();
  return (
    <div className="min-h-screen bg-[#fafafa] text-neutral-950">
      <header className="relative flex min-h-[86px] items-center border-b bg-white px-4 py-3 sm:px-9">
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Regresar al menu principal" onClick={() => router.push(`/${tenantId}`)}
            className="flex h-11 w-11 items-center justify-center rounded-lg border bg-white hover:bg-neutral-100"><ArrowLeft className="h-5 w-5" /></button>
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-neutral-950 text-sm font-bold text-white">IN</div>
        </div>
        <div className="ml-4 min-w-0 text-left sm:absolute sm:left-1/2 sm:ml-0 sm:-translate-x-1/2 sm:text-center">
          <h1 className="truncate text-lg font-bold leading-tight sm:text-2xl">{tenantId}</h1>
          <p className="truncate text-xs text-neutral-500 sm:text-sm">{title}</p>
        </div>
      </header>
      <main className="w-full px-4 py-5 sm:px-8">{children}</main>
    </div>
  );
}
