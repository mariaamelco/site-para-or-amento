import Dexie, { type Table } from "dexie";

import { sortEvents } from "@/lib/events";
import {
  calendarEventSchema,
  eventExpired,
  eventExpiresAt,
} from "@/lib/schemas/event";
import type { CalendarEvent, EventColor } from "@/lib/types";

const DB_NAME = "jm_agenda";

class AgendaDatabase extends Dexie {
  events!: Table<CalendarEvent, string>;

  constructor() {
    super(DB_NAME);
    // Índices: `expiresAt` para apagar os vencidos e `start` para consultar períodos.
    this.version(1).stores({ events: "id, start, expiresAt" });
  }
}

let database: AgendaDatabase | null = null;

function db(): AgendaDatabase {
  if (!database) database = new AgendaDatabase();
  return database;
}

/** Id único de cada evento, gerado na criação. */
export function newEventId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Dados que o formulário grava; `createdAt`/`expiresAt` são do banco. */
export interface EventDraft {
  title: string;
  start: number;
  end: number;
  color: EventColor;
  /** Nome do cliente; vazio ou ausente quando não informado. */
  client?: string;
}

/** Nome do cliente gravado sem espaços nas pontas; `undefined` se vazio. */
function normalizeClient(client: string | undefined): string | undefined {
  const trimmed = client?.trim();
  return trimmed ? trimmed : undefined;
}

/** Apaga do IndexedDB os eventos que já venceram (usa o índice de expiração). */
export async function pruneExpiredEvents(now = Date.now()): Promise<number> {
  return db().events.where("expiresAt").belowOrEqual(now).delete();
}

/**
 * Eventos válidos e ainda não vencidos, em memória para renderizar o mês e o
 * dia. Registros inválidos ou vencidos são ignorados sem quebrar a leitura.
 */
export async function listEvents(now = Date.now()): Promise<CalendarEvent[]> {
  await pruneExpiredEvents(now);
  const rows = await db().events.orderBy("start").toArray();

  return sortEvents(
    rows.flatMap((row) => {
      const parsed = calendarEventSchema.safeParse(row);
      if (!parsed.success || eventExpired(parsed.data, now)) return [];
      return [parsed.data];
    }),
  );
}

/** Cria o evento com `createdAt` e `expiresAt` (criação + 1 mês). */
export async function createEvent(
  draft: EventDraft,
  now = Date.now(),
): Promise<CalendarEvent> {
  const event: CalendarEvent = {
    id: newEventId(),
    title: draft.title.trim(),
    start: draft.start,
    end: draft.end,
    color: draft.color,
    client: normalizeClient(draft.client),
    createdAt: now,
    expiresAt: eventExpiresAt(now),
  };
  const parsed = calendarEventSchema.safeParse(event);
  if (!parsed.success) throw new Error("Evento inválido.");

  await pruneExpiredEvents(now);
  await db().events.add(parsed.data);
  return parsed.data;
}

/**
 * Atualiza título, cliente, início, fim e cor. `createdAt` e `expiresAt` são
 * mantidos: editar não renova a validade do evento.
 */
export async function updateEvent(
  id: string,
  draft: EventDraft,
): Promise<CalendarEvent> {
  const current = await db().events.get(id);
  if (!current) throw new Error("Evento não encontrado.");

  const updated: CalendarEvent = {
    ...current,
    title: draft.title.trim(),
    start: draft.start,
    end: draft.end,
    color: draft.color,
    client: normalizeClient(draft.client),
  };
  const parsed = calendarEventSchema.safeParse(updated);
  if (!parsed.success) throw new Error("Evento inválido.");

  await db().events.put(parsed.data);
  return parsed.data;
}

/** Remove o registro pelo id. */
export async function deleteEvent(id: string): Promise<void> {
  await db().events.delete(id);
}
