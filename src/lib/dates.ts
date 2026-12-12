/**
 * Utilidades puras de data/hora no fuso local. Nada aqui formata texto nem
 * conhece o domínio: a agenda usa estas funções para converter entre timestamps
 * e os valores de `<input type="datetime-local">`.
 */

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Timestamp do início do dia local. */
export function startOfDay(time: number): number {
  const date = new Date(time);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

/** Soma dias do calendário preservando o horário local. */
export function addDays(time: number, days: number): number {
  const date = new Date(time);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds(),
  ).getTime();
}

/** Soma meses; 31/01 + 1 mês vira 28/02 (último dia do mês alvo). */
export function addMonthsClamped(time: number, months: number): number {
  const date = new Date(time);
  const day = date.getDate();
  const target = new Date(time);
  target.setDate(1);
  target.setMonth(target.getMonth() + months);
  const lastDay = new Date(
    target.getFullYear(),
    target.getMonth() + 1,
    0,
  ).getDate();
  target.setDate(Math.min(day, lastDay));
  return target.getTime();
}

/** Mesmo dia no calendário local. */
export function isSameDay(a: number, b: number): boolean {
  const dateA = new Date(a);
  const dateB = new Date(b);
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  );
}

/** Chave `yyyy-mm-dd` da data local. */
export function dateKey(time: number): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Timestamp local no formato aceito por `<input type="datetime-local">`. */
export function toDateTimeLocal(time: number): string {
  const date = new Date(time);
  return `${dateKey(time)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Lê `yyyy-mm-ddThh:mm` como horário local. Devolve `NaN` para entrada
 * inválida, incluindo datas que o `Date` normalizaria (ex.: 31/02).
 */
export function parseDateTimeLocal(value: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(
    value.trim(),
  );
  if (!match) return NaN;

  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);

  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  const valid =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hour &&
    date.getMinutes() === minute;
  return valid ? date.getTime() : NaN;
}

/** Minutos desde o início do dia local, limitados a `0..1440`. */
export function minutesOfDay(time: number, dayStart: number): number {
  return Math.max(0, Math.min(1440, Math.round((time - dayStart) / 60_000)));
}

/** Timestamp local de uma hora cheia do dia (`0..23`). */
export function hourOfDay(dayStart: number, hour: number): number {
  const date = new Date(dayStart);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hour,
    0,
    0,
    0,
  ).getTime();
}
