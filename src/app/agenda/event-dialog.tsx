"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FileText, Receipt } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Form, useFormContext } from "@/components/layout/Form/form.layout";
import { FieldError } from "@/components/layout/Form/field";
import { DateField } from "@/components/date-field";
import { parseDateTimeLocal, toDateTimeLocal } from "@/lib/dates";
import { queueDocumentPrefill } from "@/lib/document-prefill";
import { EVENT_COLORS, EVENT_COLOR_IDS } from "@/lib/events";
import {
  eventFormSchema,
  type EventFormValues,
} from "@/lib/schemas/event";
import type { EventDraft } from "@/lib/event-store";
import type { CalendarEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * De onde o formulário de criação foi aberto. Define o que vem travado:
 * `free` (botão do mês ou flutuante) libera tudo, `day` (botão da visão do dia)
 * fixa a data de início e `hour` (clique em uma faixa) fixa também a hora.
 */
export type CreateOrigin = "free" | "day" | "hour";

export type EventDialogTarget =
  | { mode: "create"; origin: CreateOrigin; start: number; end: number }
  | { mode: "edit"; event: CalendarEvent };

interface EventDialogProps {
  target: EventDialogTarget;
  onClose: () => void;
  onCreate: (draft: EventDraft) => Promise<unknown>;
  onUpdate: (id: string, draft: EventDraft) => Promise<unknown>;
  onDelete: (id: string) => Promise<void>;
}

const SAVE_ERROR = "Não foi possível salvar o agendamento. Tente novamente.";
const DELETE_ERROR = "Não foi possível remover o agendamento. Tente novamente.";

/** O que a origem do clique permite editar, explicado dentro do formulário. */
const ORIGIN_TEXT: Record<
  CreateOrigin,
  { description: string; hint: string | null }
> = {
  free: {
    description: "Preencha os dados para adicionar o agendamento à agenda.",
    hint: null,
  },
  day: {
    description:
      "Criado pelo dia aberto: a data de início fica fixa e o horário é livre.",
    hint: "A data de início vem do dia aberto; ajuste só o horário.",
  },
  hour: {
    description:
      "Criado pela faixa de horário: só os minutos do início podem mudar.",
    hint: "A data e a hora de início vêm da faixa clicada; ajuste só os minutos.",
  },
};

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) =>
  String(hour).padStart(2, "0"),
);
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, minute) =>
  String(minute).padStart(2, "0"),
);

interface TimeSelectProps {
  id: string;
  label: string;
  value: string;
  options: readonly string[];
  disabled?: boolean;
  onChange: (value: string) => void;
}

/**
 * Hora ou minuto: botão compacto com o valor atual e uma lista flutuante
 * arredondada, sem barra de rolagem visível. Fecha sozinha ao escolher.
 */
function TimeSelect({
  id,
  label,
  value,
  options,
  disabled,
  onChange,
}: TimeSelectProps) {
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (typeof next === "string") onChange(next);
      }}
    >
      <SelectTrigger
        id={id}
        aria-label={label}
        className={cn(
          "h-9 min-w-12 justify-center rounded-lg border-0 bg-transparent px-2 text-[13px] font-medium tabular-nums outline-none",
          "hover:bg-neutral-100 focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-brand",
          "aria-expanded:bg-brand/10 aria-expanded:text-brand",
          "disabled:bg-transparent disabled:opacity-100 disabled:text-neutral-400 dark:bg-transparent dark:hover:bg-neutral-100",
        )}
      >
        <SelectValue>{(current) => String(current ?? value)}</SelectValue>
      </SelectTrigger>
      <SelectContent
        alignItemWithTrigger={false}
        sideOffset={6}
        className="no-scrollbar max-h-[min(15rem,var(--available-height))] min-w-24 rounded-xl p-1 shadow-lg ring-1 ring-neutral-200"
      >
        {options.map((option) => (
          <SelectItem
            key={option}
            value={option}
            className={cn(
              "rounded-lg py-2.5 pl-3 text-[13px] font-medium tabular-nums",
              "data-highlighted:bg-brand/10 data-highlighted:text-neutral-900",
              "data-selected:bg-brand data-selected:text-white data-highlighted:data-selected:bg-brand-dark",
            )}
          >
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface DateTimeFieldProps {
  /** Prefixo dos ids: `<prefixo>-date`, `<prefixo>-hour`, `<prefixo>-minute`. */
  idPrefix: string;
  /** Nome do campo: "Início" ou "Fim". */
  label: string;
  /** Valor no formato `yyyy-mm-ddThh:mm`. */
  value: string;
  error?: string;
  /** Aviso mostrado abaixo do campo quando ele vem travado. */
  hint?: string;
  dateDisabled?: boolean;
  hourDisabled?: boolean;
  onChange: (value: string) => void;
}

/** Data + hora de um dos lados do agendamento. */
function DateTimeField({
  idPrefix,
  label,
  value,
  error,
  hint,
  dateDisabled = false,
  hourDisabled = false,
  onChange,
}: DateTimeFieldProps) {
  const date = value.slice(0, 10);
  const hour = value.slice(11, 13);
  const minute = value.slice(14, 16);
  const errorId = `${idPrefix}-error`;

  const setDate = (next: string) => onChange(`${next}T${hour}:${minute}`);
  const setTime = (nextHour: string, nextMinute: string) =>
    onChange(`${date}T${nextHour}:${nextMinute}`);

  return (
    <div className="grid gap-1">
      <Label
        htmlFor={`${idPrefix}-date`}
        className="text-xs font-medium text-neutral-700"
      >
        {label}
      </Label>
      <div className="flex gap-1.5">
        <DateField
          id={`${idPrefix}-date`}
          label={label}
          value={date}
          disabled={dateDisabled}
          invalid={Boolean(error)}
          describedBy={error ? errorId : undefined}
          className="h-11"
          onSelect={setDate}
        />
        <div
          className={cn(
            "flex h-11 shrink-0 items-center gap-0.5 rounded-lg bg-white p-1 ring-1 ring-neutral-200 focus-within:ring-2 focus-within:ring-brand",
            error && "ring-destructive",
          )}
        >
          <TimeSelect
            id={`${idPrefix}-hour`}
            label={`Hora (${label})`}
            value={hour}
            options={HOUR_OPTIONS}
            disabled={hourDisabled}
            onChange={(next) => setTime(next, minute)}
          />
          <span
            aria-hidden="true"
            className="text-[13px] font-medium text-neutral-400"
          >
            :
          </span>
          <TimeSelect
            id={`${idPrefix}-minute`}
            label={`Minuto (${label})`}
            value={minute}
            options={MINUTE_OPTIONS}
            onChange={(next) => setTime(hour, next)}
          />
        </div>
      </div>
      {hint && (
        <p className="text-[11px] leading-snug text-neutral-500">{hint}</p>
      )}
      <FieldError id={errorId} error={error} />
    </div>
  );
}

interface EventFormFieldsProps {
  submitted: boolean;
  lockStartDate: boolean;
  lockStartHour: boolean;
  startHint?: string;
}

/** Campos do formulário; recebem o estado do contexto criado por `<Form>`. */
function EventFormFields({
  submitted,
  lockStartDate,
  lockStartHour,
  startHint,
}: EventFormFieldsProps) {
  const form = useFormContext<EventFormValues>();
  const showError = (name: keyof EventFormValues) =>
    submitted || form.isInvalid(name) ? form.errors[name] : undefined;

  const titleError = showError("title");

  return (
    <>
      <div className="grid gap-1">
        <Label htmlFor="event-title" className="text-xs font-medium text-neutral-700">
          Título
        </Label>
        <Input
          id="event-title"
          value={form.values.title}
          onChange={(event) => form.setField("title", event.target.value)}
          placeholder="Ex.: Reunião com o cliente"
          autoComplete="off"
          aria-invalid={titleError ? true : undefined}
          aria-describedby={titleError ? "event-title-error" : undefined}
          className="h-11"
        />
        <FieldError id="event-title-error" error={titleError} />
      </div>

      <div className="grid gap-1">
        <Label
          htmlFor="event-client"
          className="text-xs font-medium text-neutral-700"
        >
          Cliente{" "}
          <span className="font-normal text-neutral-500">(opcional)</span>
        </Label>
        <Input
          id="event-client"
          value={form.values.client}
          onChange={(event) => form.setField("client", event.target.value)}
          placeholder="Ex.: Maria Silva"
          autoComplete="off"
          aria-describedby="event-client-hint"
          className="h-11"
        />
        <p
          id="event-client-hint"
          className="text-[11px] leading-snug text-neutral-500"
        >
          Usado para preencher o orçamento ou o recibo depois.
        </p>
      </div>

      <DateTimeField
        idPrefix="event-start"
        label="Início"
        value={form.values.start}
        error={showError("start")}
        hint={startHint}
        dateDisabled={lockStartDate}
        hourDisabled={lockStartHour}
        onChange={(next) => form.setField("start", next)}
      />

      <DateTimeField
        idPrefix="event-end"
        label="Fim"
        value={form.values.end}
        error={showError("end")}
        onChange={(next) => form.setField("end", next)}
      />

      <fieldset className="grid gap-1.5">
        <legend className="text-xs font-medium text-neutral-700">Cor</legend>
        <div className="flex flex-wrap gap-2">
          {EVENT_COLOR_IDS.map((colorId) => {
            const color = EVENT_COLORS[colorId];
            const selected = form.values.color === colorId;
            return (
              <label key={colorId} className="cursor-pointer">
                <input
                  type="radio"
                  name="event-color"
                  value={colorId}
                  checked={selected}
                  onChange={() => form.setField("color", colorId)}
                  className="peer sr-only"
                />
                <span
                  className="flex size-10 items-center justify-center rounded-full ring-1 ring-black/10 transition-shadow peer-focus-visible:ring-2 peer-focus-visible:ring-neutral-900 peer-focus-visible:ring-offset-2 peer-checked:ring-2 peer-checked:ring-neutral-900 peer-checked:ring-offset-2"
                  style={{ backgroundColor: color.solid }}
                  aria-hidden="true"
                >
                  <Check
                    className={cn(
                      "size-4 text-white",
                      selected ? "opacity-100" : "opacity-0",
                    )}
                  />
                </span>
                <span className="sr-only">{color.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </>
  );
}

/** Formulário de criação/edição e confirmação de remoção de um agendamento. */
export function EventDialog({
  target,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: EventDialogProps) {
  const router = useRouter();
  const isEdit = target.mode === "edit";
  const origin: CreateOrigin =
    target.mode === "create" ? target.origin : "free";
  const originText = ORIGIN_TEXT[origin];
  const lockStartDate = target.mode === "create" && origin !== "free";
  const lockStartHour = target.mode === "create" && origin === "hour";

  const [values, setValues] = useState<EventFormValues>(() =>
    target.mode === "edit"
      ? {
          title: target.event.title,
          client: target.event.client ?? "",
          start: toDateTimeLocal(target.event.start),
          end: toDateTimeLocal(target.event.end),
          color: target.event.color,
        }
      : {
          title: "",
          client: "",
          start: toDateTimeLocal(target.start),
          end: toDateTimeLocal(target.end),
          color: "red",
        },
  );
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    setError(null);

    const parsed = eventFormSchema.safeParse(values);
    if (!parsed.success) return;

    const draft: EventDraft = {
      title: parsed.data.title,
      client: parsed.data.client,
      start: parseDateTimeLocal(parsed.data.start),
      end: parseDateTimeLocal(parsed.data.end),
      color: parsed.data.color,
    };

    setSaving(true);
    try {
      if (target.mode === "edit") {
        await onUpdate(target.event.id, draft);
      } else {
        await onCreate(draft);
      }
      onClose();
    } catch {
      setError(SAVE_ERROR);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (target.mode !== "edit") return;
    setError(null);
    setSaving(true);
    try {
      await onDelete(target.event.id);
      onClose();
    } catch {
      setError(DELETE_ERROR);
      setConfirmingDelete(false);
    } finally {
      setSaving(false);
    }
  }

  /**
   * Leva o cliente do agendamento para o documento escolhido. O pedido passa
   * pelo `localStorage` porque a tela inicial monta do zero ao navegar.
   */
  function handleGenerateDocument(mode: "budget" | "receipt") {
    const client = values.client.trim();
    queueDocumentPrefill({ mode, client: client || undefined });
    router.push("/");
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="scroll-slim max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {confirmingDelete && target.mode === "edit" ? (
          <>
            <DialogHeader>
              <DialogTitle>Remover agendamento?</DialogTitle>
              <DialogDescription>
                O agendamento “{target.event.title}” será apagado. Essa ação não
                pode ser desfeita.
              </DialogDescription>
            </DialogHeader>
            {error && (
              <p role="alert" className="text-[12.5px] text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-11"
                onClick={() => setConfirmingDelete(false)}
                disabled={saving}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="h-11"
                onClick={handleDelete}
                disabled={saving}
              >
                {saving ? "Removendo…" : "Remover"}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                {isEdit ? "Editar agendamento" : "Novo agendamento"}
              </DialogTitle>
              <DialogDescription>
                {isEdit
                  ? "Altere os dados e salve para atualizar a agenda."
                  : originText.description}
              </DialogDescription>
            </DialogHeader>

            <Form
              schema={eventFormSchema}
              values={values}
              onValuesChange={(patch) =>
                setValues((previous) => ({ ...previous, ...patch }))
              }
              idPrefix="event"
            >
              <form onSubmit={handleSubmit} className="grid gap-3" noValidate>
                <EventFormFields
                  submitted={submitted}
                  lockStartDate={lockStartDate}
                  lockStartHour={lockStartHour}
                  startHint={originText.hint ?? undefined}
                />

                {isEdit && (
                  <div className="grid gap-2 rounded-xl bg-neutral-50 p-2.5 ring-1 ring-neutral-200">
                    <p className="text-[11px] font-semibold tracking-wide text-neutral-500 uppercase">
                      Documento do cliente
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 bg-white"
                        onClick={() => handleGenerateDocument("budget")}
                        disabled={saving}
                      >
                        <FileText />
                        Orçamento
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 bg-white"
                        onClick={() => handleGenerateDocument("receipt")}
                        disabled={saving}
                      >
                        <Receipt />
                        Recibo
                      </Button>
                    </div>
                    <p className="text-[11px] leading-snug text-neutral-500">
                      Abre o documento já com o cliente do agendamento, pronto
                      para completar os itens.
                    </p>
                  </div>
                )}

                {error && (
                  <p role="alert" className="text-[12.5px] text-destructive">
                    {error}
                  </p>
                )}

                <DialogFooter className="mt-1">
                  {isEdit && (
                    <Button
                      type="button"
                      variant="destructive"
                      className="h-11 sm:mr-auto"
                      onClick={() => setConfirmingDelete(true)}
                      disabled={saving}
                    >
                      Remover
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11"
                    onClick={onClose}
                    disabled={saving}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" className="h-11" disabled={saving}>
                    {saving ? "Salvando…" : "Salvar"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
