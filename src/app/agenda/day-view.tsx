"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { isSameDay, minutesOfDay, startOfDay } from "@/lib/dates";
import {
  EVENT_COLORS,
  HOURS_IN_DAY,
  HOUR_HEIGHT,
  MIN_EVENT_HEIGHT,
  formatFullDate,
  formatShortDate,
  formatTimeRange,
  hourRange,
  layoutDay,
  scrollMinutesForDay,
} from "@/lib/events";
import type { CalendarEvent } from "@/lib/types";

const HOURS = Array.from({ length: HOURS_IN_DAY }, (_, hour) => hour);

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

interface DayViewProps {
  day: number;
  events: readonly CalendarEvent[];
  onBack: () => void;
  onPreviousDay: () => void;
  onNextDay: () => void;
  onCreate: () => void;
  onCreateAt: (start: number, end: number) => void;
  onOpenEvent: (event: CalendarEvent) => void;
}

/** Visão do dia: cabeçalho e faixas de uma hora com os agendamentos. */
export function DayView({
  day,
  events,
  onBack,
  onPreviousDay,
  onNextDay,
  onCreate,
  onCreateAt,
  onOpenEvent,
}: DayViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const positioned = useMemo(() => layoutDay(events, day), [events, day]);
  const isEmpty = positioned.length === 0;

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTop =
      (scrollMinutesForDay(events, day, Date.now()) / 60) * HOUR_HEIGHT;
  }, [day, events]);

  const dayStart = startOfDay(day);
  const showNow = isSameDay(day, now);
  const nowTop = (minutesOfDay(now, dayStart) / 60) * HOUR_HEIGHT;

  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11 shrink-0"
          aria-label="Voltar ao mês"
          onClick={onBack}
        >
          <ArrowLeft />
        </Button>
        <span aria-hidden className="h-6 w-px shrink-0 bg-neutral-200" />
        <div className="flex min-w-0 flex-1 items-center gap-0.5 sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Dia anterior"
            onClick={onPreviousDay}
          >
            <ChevronLeft />
          </Button>
          <h1
            className="min-w-0 flex-1 text-center text-[13px] leading-tight font-semibold text-neutral-900 sm:text-base"
            aria-live="polite"
          >
            <span className="sm:hidden">{formatShortDate(day)}</span>
            <span className="hidden sm:inline">{formatFullDate(day)}</span>
          </h1>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Próximo dia"
            onClick={onNextDay}
          >
            <ChevronRight />
          </Button>
          <Button
            type="button"
            className="h-11 shrink-0"
            onClick={onCreate}
            aria-label="Criar agendamento neste dia"
          >
            <Plus />
            <span className="hidden sm:inline">Agendamento</span>
          </Button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="scroll-slim mt-3 max-h-[calc(100dvh-210px)] min-h-[320px] overflow-y-auto overscroll-contain rounded-xl bg-white shadow-sm ring-1 ring-black/5"
        aria-label={`Horários de ${formatFullDate(day)}`}
      >
        <div
          className="relative"
          style={{ height: HOURS_IN_DAY * HOUR_HEIGHT }}
        >
          {isEmpty && (
            <p className="pointer-events-none sticky top-0 z-10 mx-auto w-fit rounded-full bg-white/95 px-3 py-1 text-center text-[11.5px] font-medium text-neutral-500 ring-1 ring-neutral-200">
              Nenhum agendamento neste dia. Toque em um horário para criar.
            </p>
          )}

          {HOURS.map((hour) => {
            const range = hourRange(day, hour);
            return (
              <div
                key={hour}
                className="group absolute inset-x-0"
                style={{ top: hour * HOUR_HEIGHT, height: HOUR_HEIGHT }}
              >
                <button
                  type="button"
                  onClick={() => onCreateAt(range.start, range.end)}
                  aria-label={`Criar agendamento às ${hourLabel(hour)}`}
                  className="absolute inset-0 w-full text-left hover:bg-brand/[0.04] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset focus-visible:outline-none"
                />
                <span className="pointer-events-none absolute top-0.5 left-2 text-[11px] tabular-nums text-neutral-500">
                  {hourLabel(hour)}
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 left-12 flex items-center justify-center"
                >
                  <span className="opacity-0 transition-opacity group-hover:opacity-60 group-focus-within:opacity-60">
                    <Plus className="size-3.5" />
                  </span>
                </span>
                <span className="pointer-events-none absolute inset-x-0 top-0 border-t border-neutral-200" />
              </div>
            );
          })}

          <div className="pointer-events-none absolute inset-y-0 right-0 left-12">
            {positioned.map((item) => {
              const color = EVENT_COLORS[item.event.color];
              const height = Math.max(item.height, MIN_EVENT_HEIGHT);

              return (
                <button
                  key={item.event.id}
                  type="button"
                  onClick={() => onOpenEvent(item.event)}
                  aria-label={`${item.event.title}, ${formatTimeRange(item.start, item.end)}. Editar agendamento`}
                  style={{
                    top: item.top,
                    height,
                    left: `${(item.lane / item.lanes) * 100}%`,
                    width: `${100 / item.lanes}%`,
                  }}
                  className="pointer-events-auto absolute rounded-md px-0.5 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset focus-visible:outline-none"
                >
                  <span
                    className="flex h-full w-full flex-col overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-left"
                    style={{
                      borderLeftColor: color.solid,
                      backgroundColor: color.soft,
                      color: color.text,
                    }}
                  >
                    <span className="truncate text-[12px] leading-tight font-medium">
                      {item.event.title}
                    </span>
                    {height >= 40 && (
                      <span className="truncate text-[11px] leading-tight opacity-80">
                        {item.clippedStart ? "…" : ""}
                        {formatTimeRange(item.start, item.end)}
                        {item.clippedEnd ? " …" : ""}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {showNow && (
            <div
              className="pointer-events-none absolute inset-x-0 z-20"
              style={{ top: nowTop }}
              aria-hidden="true"
            >
              <div className="relative ml-12 border-t-2 border-brand">
                <span className="absolute -top-1.5 -left-1.5 size-3 rounded-full bg-brand" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
