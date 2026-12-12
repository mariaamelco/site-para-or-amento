"use client";

import dynamic from "next/dynamic";

/**
 * A agenda depende do IndexedDB, então só pode ser renderizada no navegador.
 * Enquanto ela carrega, o estado é de carregamento — nunca um calendário vazio.
 */
const AgendaShell = dynamic(
  () => import("./agenda-shell").then((mod) => mod.AgendaShell),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-1 items-center justify-center py-16 text-sm text-neutral-500">
        Carregando agenda…
      </div>
    ),
  },
);

export default function AgendaPage() {
  return <AgendaShell />;
}
