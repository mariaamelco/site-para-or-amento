"use client";

import { useEffect, useRef } from "react";

import { takeDocumentPrefill } from "@/lib/document-prefill";
import type { DocumentPrefill } from "@/lib/schemas/document-prefill";

/**
 * Consome uma única vez, na montagem, o pedido de documento deixado pelo
 * agendamento. A leitura é destrutiva: o pedido não volta ao recarregar a
 * página. `onPrefill` deve ser estável (`useCallback`).
 */
export function useDocumentPrefill(
  onPrefill: (prefill: DocumentPrefill) => void,
) {
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const prefill = takeDocumentPrefill();
    if (prefill) onPrefill(prefill);
  }, [onPrefill]);
}
