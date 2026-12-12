import type { DocumentPrefill } from "@/lib/schemas/document-prefill";
import { documentPrefillSchema } from "@/lib/schemas/document-prefill";
import { loadJSON, removeKey, saveJSON, STORAGE_KEYS } from "@/lib/storage";

/**
 * Guarda o pedido de documento para a tela inicial consumir. A fila tem uma
 * posição: o pedido mais recente substitui o anterior.
 */
export function queueDocumentPrefill(prefill: DocumentPrefill): void {
  saveJSON(STORAGE_KEYS.prefill, prefill);
}

/**
 * Lê e apaga o pedido pendente. A leitura é sempre destrutiva para o pedido não
 * voltar a ser aplicado ao recarregar a página. Valores inválidos são
 * descartados sem quebrar a tela.
 */
export function takeDocumentPrefill(): DocumentPrefill | null {
  const raw = loadJSON<unknown>(STORAGE_KEYS.prefill, null);
  removeKey(STORAGE_KEYS.prefill);
  const parsed = documentPrefillSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
