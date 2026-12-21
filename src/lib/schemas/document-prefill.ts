import { z } from "zod";
import { EVENT_CLIENT_MAX } from "@/lib/schemas/event";

/**
 * Pedido de documento vindo de outra tela (hoje, só do agendamento). Viaja pelo
 * `localStorage` porque a navegação entre rotas cria uma árvore nova.
 */
export const documentPrefillSchema = z.object({
  mode: z.enum(["budget", "receipt"]),
  /** Nome do cliente que já vai preenchido; vazio quando o evento não tem um. */
  client: z.string().trim().max(EVENT_CLIENT_MAX).optional(),
});

export type DocumentPrefill = z.infer<typeof documentPrefillSchema>;
