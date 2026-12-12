"use client";

import { useCallback, useEffect, useState } from "react";

import { sortEvents } from "@/lib/events";
import {
  createEvent,
  deleteEvent,
  listEvents,
  updateEvent,
  type EventDraft,
} from "@/lib/event-store";
import type { CalendarEvent } from "@/lib/types";

/**
 * Eventos da agenda carregados do IndexedDB. `events` é `null` enquanto o
 * primeiro carregamento acontece; `failed` avisa que o banco não respondeu e
 * que nada será salvo.
 */
export function useCalendarEvents() {
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    listEvents()
      .then((rows) => {
        if (!alive) return;
        setEvents(rows);
        setFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        setEvents([]);
        setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const create = useCallback(async (draft: EventDraft) => {
    const created = await createEvent(draft);
    setEvents((current) => sortEvents([...(current ?? []), created]));
    return created;
  }, []);

  const update = useCallback(async (id: string, draft: EventDraft) => {
    const updated = await updateEvent(id, draft);
    setEvents((current) =>
      sortEvents((current ?? []).map((item) => (item.id === id ? updated : item))),
    );
    return updated;
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteEvent(id);
    setEvents((current) => (current ?? []).filter((item) => item.id !== id));
  }, []);

  return {
    events,
    loading: events === null,
    failed,
    create,
    update,
    remove,
  };
}
