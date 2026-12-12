"use client";

import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  WEEKDAY_LABELS,
  formatDayLabel,
  formatMonthTitle,
  monthGrid,
} from "@/lib/calendar";
import { isSameDay } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** `yyyy-mm-dd` de uma data local; `NaN` quando o texto não é uma data. */
function parseDayKey(key: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.trim());
  if (!match) return NaN;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  const valid =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
  return valid ? date.getTime() : NaN;
}

/** "sex., 11 de dez." — o ano só aparece quando não é o ano corrente. */
function formatFieldDate(time: number, now: number): string {
  const date = new Date(time);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    ...(sameYear ? {} : { year: "2-digit" as const }),
  }).format(date);
}

/** Mês do timestamp, no formato usado pelo calendário. */
function monthOf(time: number): { year: number; month: number } {
  const date = new Date(time);
  return { year: date.getFullYear(), month: date.getMonth() };
}

interface DateFieldProps {
  id: string;
  /** Data selecionada no formato `yyyy-mm-dd` (vazia mostra "Escolher data"). */
  value: string;
  /** Nome do campo ("Início", "Data"), usado nos rótulos acessíveis. */
  label: string;
  describedBy?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** Somado ao botão: permite ajustar altura e largura no formulário. */
  className?: string;
  onSelect: (date: string) => void;
}

/**
 * Campo de data: botão com a data escolhida e um calendário flutuante nos
 * moldes do da agenda (cores da marca, células de 40 px, sem barra de rolagem).
 * A lista abre em portal, então não é cortada pelo card nem pelo diálogo.
 */
export function DateField({
  id,
  value,
  label,
  describedBy,
  invalid,
  disabled,
  className,
  onSelect,
}: DateFieldProps) {
  const [today] = useState(() => Date.now());
  const parsed = parseDayKey(value);
  const selected = Number.isNaN(parsed) ? today : parsed;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => monthOf(selected));

  // Abrir sempre mostra o mês da data escolhida.
  function handleOpenChange(next: boolean) {
    if (next) setView(monthOf(selected));
    setOpen(next);
  }

  function shiftMonth(delta: number) {
    setView((current) => {
      const date = new Date(current.year, current.month + delta, 1);
      return { year: date.getFullYear(), month: date.getMonth() };
    });
  }

  const cells = monthGrid(view.year, view.month);
  const text = Number.isNaN(parsed) ? "Escolher data" : formatFieldDate(selected, today);

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        aria-label={Number.isNaN(parsed) ? `${label}: escolher data` : `${label}: ${text}`}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className={cn(
          "flex h-10 w-full min-w-0 items-center gap-1.5 rounded-lg bg-white px-2.5 text-left text-[13px] font-medium text-neutral-800 ring-1 ring-neutral-200 transition-colors",
          "hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none",
          "disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-500 disabled:ring-neutral-200",
          "aria-expanded:ring-2 aria-expanded:ring-brand",
          invalid && "ring-destructive",
          className,
        )}
      >
        <CalendarDays
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0",
            disabled ? "text-neutral-400" : "text-brand",
          )}
        />
        <span className={cn("truncate", Number.isNaN(parsed) && "text-neutral-400")}>
          {text}
        </span>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-[18.5rem] max-w-[calc(100vw-1.5rem)] rounded-xl bg-white p-2 ring-neutral-200"
      >
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            aria-label="Mês anterior"
            onClick={() => shiftMonth(-1)}
            className="flex size-8 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <span
            className="text-[12.5px] font-semibold text-neutral-800"
            aria-live="polite"
          >
            {formatMonthTitle(view.year, view.month)}
          </span>
          <button
            type="button"
            aria-label="Próximo mês"
            onClick={() => shiftMonth(1)}
            className="flex size-8 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div
          aria-hidden="true"
          className="mt-1 grid grid-cols-7 text-center text-[10px] font-semibold tracking-wide text-neutral-400 uppercase"
        >
          {WEEKDAY_LABELS.map((weekday, index) => (
            <span key={`${weekday}-${index}`} className="py-1">
              {weekday}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((cell) => {
            const isSelected = isSameDay(cell.time, selected);
            const isToday = isSameDay(cell.time, today);

            return (
              <button
                key={cell.key}
                type="button"
                data-picker-date={cell.key}
                aria-label={formatDayLabel(cell.time)}
                aria-pressed={isSelected}
                aria-current={isToday ? "date" : undefined}
                onClick={() => {
                  onSelect(cell.key);
                  setOpen(false);
                }}
                className={cn(
                  "flex h-10 items-center justify-center rounded-lg text-[12.5px] font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none",
                  cell.inMonth ? "text-neutral-800" : "text-neutral-400",
                  isSelected
                    ? "bg-brand text-white hover:bg-brand-dark"
                    : "hover:bg-neutral-100",
                  !isSelected && isToday && "text-brand ring-1 ring-brand/40",
                )}
              >
                {new Date(cell.time).getDate()}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
