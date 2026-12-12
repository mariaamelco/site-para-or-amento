"use client";

import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Plus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatMonthTitle } from "@/lib/calendar";
import { addDays, startOfDay } from "@/lib/dates";
import { defaultEventRange } from "@/lib/events";
import { useCalendarEvents } from "@/lib/hooks/event";
import type { CalendarEvent } from "@/lib/types";
import { DayView } from "./day-view";
import { EventDialog, type EventDialogTarget } from "./event-dialog";
import { MonthView } from "./month-view";

interface MonthNavigationProps {
  year: number;
  month: number;
  /** `true` quando o mês exibido já é o mês atual: o atalho não faz nada. */
  isCurrentMonth: boolean;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
  onPreviousYear: () => void;
  onNextYear: () => void;
  onToday: () => void;
}

/** Título do mês, setas de mês/ano e o atalho para o mês atual. */
function MonthNavigation({
  year,
  month,
  isCurrentMonth,
  onPreviousMonth,
  onNextMonth,
  onPreviousYear,
  onNextYear,
  onToday,
}: MonthNavigationProps) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <h1
        className="text-lg font-semibold text-neutral-900"
        aria-live="polite"
      >
        {formatMonthTitle(year, month)}
      </h1>
      <div className="flex items-center gap-2 sm:ml-auto">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={onToday}
          disabled={isCurrentMonth}
        >
          Hoje
        </Button>
        <div className="ml-auto flex items-center gap-1 sm:ml-0">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label="Ano anterior"
            onClick={onPreviousYear}
          >
            <ChevronsLeft />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label="Mês anterior"
            onClick={onPreviousMonth}
          >
            <ChevronLeft />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label="Próximo mês"
            onClick={onNextMonth}
          >
            <ChevronRight />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label="Próximo ano"
            onClick={onNextYear}
          >
            <ChevronsRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Agenda: visão do mês (tela inicial) e visão do dia, com criação, edição e
 * remoção de agendamentos persistidos no IndexedDB.
 */
export function AgendaShell() {
  const [today] = useState(() => startOfDay(Date.now()));
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [dialog, setDialog] = useState<EventDialogTarget | null>(null);
  const { events, loading, failed, create, update, remove } =
    useCalendarEvents();
  const eventList = events ?? [];

  function shiftMonth(delta: number) {
    setMonth((current) => {
      const date = new Date(current.year, current.month + delta, 1);
      return { year: date.getFullYear(), month: date.getMonth() };
    });
  }

  function shiftYear(delta: number) {
    setMonth((current) => ({ year: current.year + delta, month: current.month }));
  }

  function goToCurrentMonth() {
    const now = new Date(today);
    setMonth({ year: now.getFullYear(), month: now.getMonth() });
  }

  function shiftDay(delta: number) {
    setOpenDay((current) => (current === null ? current : addDays(current, delta)));
  }

  /** Dia usado quando o botão de criar é acionado fora da visão do dia. */
  function creationDay(): number {
    if (openDay !== null) return openDay;
    const visible = new Date(month.year, month.month, 1);
    const current = new Date(today);
    const sameMonth =
      visible.getFullYear() === current.getFullYear() &&
      visible.getMonth() === current.getMonth();
    return sameMonth ? today : visible.getTime();
  }

  /** Mês exibido é o mês de hoje: o atalho “Hoje” fica desabilitado. */
  const isCurrentMonth = (() => {
    const current = new Date(today);
    return (
      month.year === current.getFullYear() && month.month === current.getMonth()
    );
  })();

  /** Botão do mês ou flutuante: o formulário abre sem restrições. */
  function startCreate() {
    const range = defaultEventRange(creationDay());
    setDialog({
      mode: "create",
      origin: "free",
      start: range.start,
      end: range.end,
    });
  }

  /** Botão da visão do dia: a data de início vem do dia aberto. */
  function startCreateOnDay() {
    const range = defaultEventRange(creationDay());
    setDialog({
      mode: "create",
      origin: "day",
      start: range.start,
      end: range.end,
    });
  }

  /** Clique em uma faixa de hora: data e hora de início já vêm preenchidas. */
  function startCreateAt(start: number, end: number) {
    setDialog({ mode: "create", origin: "hour", start, end });
  }

  function startEdit(event: CalendarEvent) {
    setDialog({ mode: "edit", event });
  }

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-3 pt-4 pb-28 sm:px-4">
      {failed && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-900 ring-1 ring-amber-200"
        >
          O armazenamento do navegador não está disponível. A agenda continua
          funcionando, mas os agendamentos não serão salvos.
        </p>
      )}

      {loading ? (
        <div
          role="status"
          className="flex flex-1 items-center justify-center py-16 text-sm text-neutral-500"
        >
          Carregando agenda…
        </div>
      ) : openDay === null ? (
        <section aria-label="Agenda do mês" className="flex flex-col gap-3">
          <MonthNavigation
            year={month.year}
            month={month.month}
            isCurrentMonth={isCurrentMonth}
            onPreviousMonth={() => shiftMonth(-1)}
            onNextMonth={() => shiftMonth(1)}
            onPreviousYear={() => shiftYear(-1)}
            onNextYear={() => shiftYear(1)}
            onToday={goToCurrentMonth}
          />
          <MonthView
            year={month.year}
            month={month.month}
            events={eventList}
            today={today}
            onSelectDay={(day) => setOpenDay(day)}
          />
        </section>
      ) : (
        <section aria-label="Agenda do dia" className="flex flex-col">
          <DayView
            day={openDay}
            events={eventList}
            onBack={() => setOpenDay(null)}
            onPreviousDay={() => shiftDay(-1)}
            onNextDay={() => shiftDay(1)}
            onCreate={startCreateOnDay}
            onCreateAt={startCreateAt}
            onOpenEvent={startEdit}
          />
        </section>
      )}

      <Button
        type="button"
        aria-label="Criar agendamento"
        title="Criar agendamento"
        onClick={startCreate}
        disabled={loading}
        className="fixed right-4 bottom-6 z-30 size-14 rounded-full shadow-lg sm:right-6"
      >
        <Plus className="size-6" />
      </Button>

      {dialog && (
        <EventDialog
          key={
            dialog.mode === "edit"
              ? dialog.event.id
              : `create-${dialog.origin}-${dialog.start}`
          }
          target={dialog}
          onClose={() => setDialog(null)}
          onCreate={create}
          onUpdate={update}
          onDelete={remove}
        />
      )}
    </main>
  );
}
