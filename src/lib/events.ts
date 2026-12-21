import { addDays, hourOfDay, isSameDay, minutesOfDay, startOfDay } from "@/lib/dates";
import type { CalendarEvent, EventColor } from "@/lib/types";

/** Faixas de hora da visão do dia: 00:00 até 23:00. */
export const HOURS_IN_DAY = 24;

/** Altura de uma faixa de uma hora, em pixels (mesma em todas as telas). */
export const HOUR_HEIGHT = 64;

/** Altura mínima de um evento curto, para continuar tocável. */
export const MIN_EVENT_HEIGHT = 28;

export const EVENT_COLOR_IDS: readonly EventColor[] = [
  "red",
  "orange",
  "green",
  "blue",
  "violet",
  "gray",
];

interface EventColorStyle {
  label: string;
  /** Cor forte: marcador, borda e linha do evento. */
  solid: string;
  /** Fundo claro do bloco do evento. */
  soft: string;
  /** Texto sobre o fundo claro. */
  text: string;
}

export const EVENT_COLORS: Record<EventColor, EventColorStyle> = {
  red: {
    label: "Vermelho",
    solid: "#c43333",
    soft: "#fdecec",
    text: "#7f1d1d",
  },
  orange: {
    label: "Laranja",
    solid: "#c2620a",
    soft: "#fdf1de",
    text: "#78350f",
  },
  green: {
    label: "Verde",
    solid: "#15803d",
    soft: "#e8f5ec",
    text: "#14532d",
  },
  blue: {
    label: "Azul",
    solid: "#1d4ed8",
    soft: "#e8eefc",
    text: "#1e3a8a",
  },
  violet: {
    label: "Roxo",
    solid: "#6d28d9",
    soft: "#f1ecfd",
    text: "#4c1d95",
  },
  gray: {
    label: "Cinza",
    solid: "#525252",
    soft: "#f1f1f1",
    text: "#262626",
  },
};

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Quinta-feira, 11 de dezembro" — título da visão do dia. */
export function formatFullDate(time: number): string {
  const text = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(time));
  return capitalize(text);
}

/** "11/12/26" — título compacto da visão do dia em telas pequenas. */
export function formatShortDate(time: number): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(new Date(time));
}

/** "sem agendamentos", "1 agendamento", "3 agendamentos". */
export function eventCountLabel(count: number): string {
  if (count === 0) return "sem agendamentos";
  return count === 1 ? "1 agendamento" : `${count} agendamentos`;
}

/** "09:30" no fuso local. */
export function formatTime(time: number): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(time));
}

/** "09:30 – 10:30". */
export function formatTimeRange(start: number, end: number): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

/** Ordem de leitura: início, fim e título. */
export function sortEvents(events: readonly CalendarEvent[]): CalendarEvent[] {
  return [...events].sort(
    (a, b) =>
      a.start - b.start ||
      a.end - b.end ||
      a.title.localeCompare(b.title, "pt-BR"),
  );
}

/** Eventos que ocupam o dia, incluindo os que atravessam dias. */
export function eventsOnDay(
  events: readonly CalendarEvent[],
  dayTime: number,
): CalendarEvent[] {
  const dayStart = startOfDay(dayTime);
  const dayEnd = addDays(dayStart, 1);
  return events.filter(
    (event) => event.start < dayEnd && event.end > dayStart,
  );
}

export interface DaySegment {
  event: CalendarEvent;
  /** Início recortado ao dia exibido. */
  start: number;
  /** Fim recortado ao dia exibido. */
  end: number;
  clippedStart: boolean;
  clippedEnd: boolean;
}

/** Recorta os eventos ao dia exibido e ordena por horário. */
export function daySegments(
  events: readonly CalendarEvent[],
  dayTime: number,
): DaySegment[] {
  const dayStart = startOfDay(dayTime);
  const dayEnd = addDays(dayStart, 1);

  return eventsOnDay(events, dayStart)
    .map((event) => {
      const start = Math.max(event.start, dayStart);
      const end = Math.min(event.end, dayEnd);
      return {
        event,
        start,
        end,
        clippedStart: event.start < dayStart,
        clippedEnd: event.end > dayEnd,
      };
    })
    .filter((segment) => segment.end > segment.start)
    .sort(
      (a, b) =>
        a.start - b.start ||
        b.end - a.end ||
        a.event.title.localeCompare(b.event.title, "pt-BR"),
    );
}

export interface PositionedEvent extends DaySegment {
  /** Coluna do evento dentro do grupo de horários sobrepostos. */
  lane: number;
  /** Quantas colunas o grupo precisa. */
  lanes: number;
  /** Distância em pixels desde o topo do dia. */
  top: number;
  /** Altura proporcional à duração. */
  height: number;
}

/**
 * Distribui os eventos do dia em colunas: quem se sobrepõe no tempo fica lado
 * a lado; quem termina antes do próximo começar pode reusar a mesma coluna.
 */
export function layoutDay(
  events: readonly CalendarEvent[],
  dayTime: number,
  hourHeight = HOUR_HEIGHT,
): PositionedEvent[] {
  const dayStart = startOfDay(dayTime);
  const segments = daySegments(events, dayStart);

  let positioned: PositionedEvent[] = [];
  let cluster: PositionedEvent[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = Number.NEGATIVE_INFINITY;

  const flush = () => {
    const lanes = Math.max(laneEnds.length, 1);
    for (const item of cluster) item.lanes = lanes;
    positioned = positioned.concat(cluster);
    cluster = [];
    laneEnds = [];
    clusterEnd = Number.NEGATIVE_INFINITY;
  };

  for (const segment of segments) {
    if (segment.start >= clusterEnd) flush();

    let lane = laneEnds.findIndex((end) => end <= segment.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(segment.end);
    } else {
      laneEnds[lane] = segment.end;
    }
    clusterEnd = Math.max(clusterEnd, segment.end);

    const startMinutes = minutesOfDay(segment.start, dayStart);
    const endMinutes = minutesOfDay(segment.end, dayStart);
    cluster.push({
      ...segment,
      lane,
      lanes: 1,
      top: (startMinutes / 60) * hourHeight,
      height: ((endMinutes - startMinutes) / 60) * hourHeight,
    });
  }
  flush();

  return positioned;
}

/**
 * Minutos para onde a visão do dia deve rolar ao abrir: o primeiro evento,
 * o horário atual (se o dia é hoje) ou 08:00.
 */
export function scrollMinutesForDay(
  events: readonly CalendarEvent[],
  dayTime: number,
  now = Date.now(),
): number {
  const dayStart = startOfDay(dayTime);
  const first = daySegments(events, dayStart)[0];
  if (first) return Math.max(0, minutesOfDay(first.start, dayStart) - 30);
  if (isSameDay(dayTime, now)) {
    return Math.max(0, minutesOfDay(now, dayStart) - 120);
  }
  return 8 * 60;
}

/** Intervalo sugerido ao criar um evento a partir do botão de ação. */
export function defaultEventRange(
  dayTime: number,
  now = Date.now(),
): { start: number; end: number } {
  const dayStart = startOfDay(dayTime);
  const hour = isSameDay(dayTime, now)
    ? Math.min(23, new Date(now).getHours() + 1)
    : 9;
  return hourRange(dayStart, hour);
}

/** Intervalo de uma hora cheia do dia (00:00 a 23:00). */
export function hourRange(
  dayTime: number,
  hour: number,
): { start: number; end: number } {
  const start = hourOfDay(startOfDay(dayTime), hour);
  return { start, end: start + 60 * 60 * 1000 };
}
