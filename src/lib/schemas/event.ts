import { z } from "zod";

import { addMonthsClamped, parseDateTimeLocal } from "@/lib/dates";
import type { CalendarEvent } from "@/lib/types";

/** Todo evento expira 1 mês depois do momento em que foi criado. */
export const EVENT_TTL_MONTHS = 1;

/** Limite do nome do cliente, para caber no documento gerado. */
export const EVENT_CLIENT_MAX = 120;

export const eventColorSchema = z.enum([
  "red",
  "orange",
  "green",
  "blue",
  "violet",
  "gray",
]);

const titleSchema = z
  .string()
  .trim()
  .min(1, "Informe o título do agendamento.");

const clientSchema = z
  .string()
  .trim()
  .max(EVENT_CLIENT_MAX, "O nome do cliente é muito longo.");

/**
 * Valores do formulário: título, cliente opcional, início e fim como texto (o
 * início/fim vêm de `yyyy-mm-ddThh:mm`) e a cor escolhida.
 */
export const eventFormSchema = z
  .object({
    title: titleSchema,
    client: clientSchema.default(""),
    start: z.string().min(1, "Informe o início do agendamento."),
    end: z.string().min(1, "Informe o fim do agendamento."),
    color: eventColorSchema,
  })
  .superRefine((values, ctx) => {
    const start = parseDateTimeLocal(values.start);
    const end = parseDateTimeLocal(values.end);

    if (values.start && Number.isNaN(start)) {
      ctx.addIssue({
        code: "custom",
        path: ["start"],
        message: "Informe um início válido.",
      });
    }
    if (values.end && Number.isNaN(end)) {
      ctx.addIssue({
        code: "custom",
        path: ["end"],
        message: "Informe um fim válido.",
      });
    }
    if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
      ctx.addIssue({
        code: "custom",
        path: ["end"],
        message: "O fim deve ser depois do início.",
      });
    }
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;

/**
 * Registro gravado no IndexedDB. É mais frouxo que o formulário, mas ainda
 * rejeita o que não dá para renderizar: título vazio, intervalo invertido,
 * expiração inválida ou campos ausentes. Registros inválidos são ignorados na
 * leitura.
 */
export const calendarEventSchema: z.ZodType<CalendarEvent> = z
  .object({
    id: z.string().min(1),
    title: titleSchema,
    start: z.number().finite(),
    end: z.number().finite(),
    color: eventColorSchema,
    // O cliente é opcional: registros antigos não têm e um valor estragado não
    // deve derrubar o evento inteiro.
    client: clientSchema.optional().catch(undefined),
    createdAt: z.number().finite(),
    expiresAt: z.number().finite(),
  })
  .refine((event) => event.end > event.start, {
    message: "O fim deve ser depois do início.",
  })
  .refine((event) => event.expiresAt > event.createdAt, {
    message: "A expiração deve ser depois da criação.",
  });

/** Momento em que um evento criado em `createdAt` deixa de valer. */
export function eventExpiresAt(
  createdAt: number,
  months = EVENT_TTL_MONTHS,
): number {
  return addMonthsClamped(createdAt, months);
}

/** Regra do TTL: vencido a partir do instante de expiração. */
export function eventExpired(
  event: Pick<CalendarEvent, "expiresAt">,
  now = Date.now(),
): boolean {
  return event.expiresAt <= now;
}
