"use client";

import { useMemo } from "react";

import { dateKey, isSameDay } from "@/lib/dates";
import { WEEKDAY_LABELS, formatDayLabel, monthGrid } from "@/lib/calendar";
import {
  EVENT_COLORS,
  eventCountLabel,
  eventsOnDay,
} from "@/lib/events";
import type { CalendarEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MonthViewProps {
  year: number;
  /** 0 = janeiro. */
  month: number;
  events: readonly CalendarEvent[];
  today: number;
  onSelectDay: (day: number) => void;
}

/** Visão do mês: navegação no topo e grade com os dias. */
export function MonthView({
  year,
  month,
  events,
  today,
  onSelectDay,
}: MonthViewProps) {
  const cells = useMemo(() => monthGrid(year, month), [year, month]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const cell of cells) {
      map.set(cell.key, eventsOnDay(events, cell.time));
    }
    return map;
  }, [cells, events]);

  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
      <div aria-hidden="true" className="grid grid-cols-7 bg-neutral-50">
        {WEEKDAY_LABELS.map((label, index) => (
          <span
            key={`${label}-${index}`}
            className="py-2 text-center text-[10.5px] font-semibold tracking-wider text-neutral-500 uppercase"
          >
            {label}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-px bg-neutral-200/80">
        {cells.map((cell) => {
          const dayEvents = eventsByDay.get(cell.key) ?? [];
          const isToday = cell.inMonth && isSameDay(cell.time, today);

          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => onSelectDay(cell.time)}
              aria-label={`${formatDayLabel(cell.time)}, ${eventCountLabel(dayEvents.length)}${isToday ? ", hoje" : ""}`}
              data-date={dateKey(cell.time)}
              className={cn(
                "group relative flex min-h-[76px] flex-col items-stretch gap-1 p-1 text-left transition-colors sm:min-h-[96px] sm:p-1.5",
                "focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset focus-visible:outline-none",
                cell.inMonth
                  ? "bg-white hover:bg-brand/[0.04]"
                  : "bg-neutral-50/80 hover:bg-neutral-100",
              )}
            >
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full text-[13px] tabular-nums transition-colors",
                  cell.inMonth
                    ? "font-medium text-neutral-800"
                    : "font-normal text-neutral-400",
                  isToday && "bg-brand font-semibold text-white shadow-sm",
                )}
              >
                {new Date(cell.time).getDate()}
              </span>

              {dayEvents.length > 0 && (
                <>
                  <span className="flex flex-wrap items-center gap-1 px-1 sm:hidden">
                    {dayEvents.slice(0, 3).map((event) => (
                      <span
                        key={event.id}
                        className="size-1.5 rounded-full"
                        style={{
                          backgroundColor: EVENT_COLORS[event.color].solid,
                        }}
                      />
                    ))}
                    {dayEvents.length > 3 && (
                      <span className="text-[10px] font-medium text-neutral-500">
                        +{dayEvents.length - 3}
                      </span>
                    )}
                  </span>

                  <span className="hidden w-full flex-col gap-0.5 sm:flex">
                    {dayEvents.slice(0, 2).map((event) => (
                      <span
                        key={event.id}
                        className="w-full truncate rounded-md border-l-2 py-0.5 pr-1 pl-1.5 text-[11px] leading-tight"
                        style={{
                          borderLeftColor: EVENT_COLORS[event.color].solid,
                          backgroundColor: EVENT_COLORS[event.color].soft,
                          color: EVENT_COLORS[event.color].text,
                        }}
                      >
                        {event.title}
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="px-1.5 text-[10px] font-medium text-neutral-500">
                        +{dayEvents.length - 2} mais
                      </span>
                    )}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
