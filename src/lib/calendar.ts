/**
 * Peças genéricas de um calendário de mês: rótulos da semana, título do mês,
 * rótulo acessível do dia e a grade de células. Não conhece agendamento nem
 * documento — a agenda e o seletor de data dos documentos usam as mesmas.
 */

import { dateKey } from "@/lib/dates";

/** Rótulos da linha de dias da semana (domingo a sábado). */
export const WEEKDAY_LABELS = ["D", "S", "T", "Q", "Q", "S", "S"] as const;

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

/** "Dezembro 2026" — título do mês exibido. */
export function formatMonthTitle(year: number, month: number): string {
  return `${MONTH_NAMES[month]} ${year}`;
}

/** "11 de dezembro de 2026" — rótulo acessível de um dia. */
export function formatDayLabel(time: number): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(time));
}

export interface MonthCell {
  /** Início do dia local. */
  time: number;
  /** Chave `yyyy-mm-dd`. */
  key: string;
  /** `true` quando o dia pertence ao mês exibido. */
  inMonth: boolean;
}

/**
 * Todas as células necessárias para desenhar o mês: começa no domingo anterior
 * ao dia 1 e termina no sábado seguinte ao último dia.
 */
export function monthGrid(year: number, month: number): MonthCell[] {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const firstCell = new Date(year, month, 1 - firstDay.getDay());
  const lastCell = new Date(
    year,
    month,
    lastDay.getDate() + (6 - lastDay.getDay()),
  );

  const cells: MonthCell[] = [];
  let cursor = firstCell;
  while (cursor.getTime() <= lastCell.getTime()) {
    const time = cursor.getTime();
    cells.push({
      time,
      key: dateKey(time),
      inMonth: cursor.getFullYear() === year && cursor.getMonth() === month,
    });
    cursor = new Date(
      cursor.getFullYear(),
      cursor.getMonth(),
      cursor.getDate() + 1,
    );
  }
  return cells;
}
