"use client";

import { Label } from "@/components/ui/label";
import { DateField } from "@/components/date-field";
import { cn } from "@/lib/utils";
import {
  FieldError,
  fieldSizeClass,
  useFieldBinding,
  type FieldSize,
  type TextField,
} from "../field";

export interface DateFieldLayoutProps<T extends object> {
  /** Campo de data (`yyyy-mm-dd`) editado por este calendário. */
  name: TextField<T>;
  label: string;
  /** `sm` para linhas densas (ex.: itens do orçamento). */
  size?: FieldSize;
  id?: string;
  className?: string;
}

/**
 * `DateField` especializado: pega o formulário do contexto, grava só o campo
 * que recebe em `name` e mostra o erro do schema abaixo do calendário.
 */
export function DateFieldLayout<T extends object>({
  name,
  label,
  size = "default",
  id,
  className,
}: DateFieldLayoutProps<T>) {
  const field = useFieldBinding<T>(name, id);
  const sizes = fieldSizeClass[size];

  return (
    <div
      data-variant={field.invalid ? "invalid" : "default"}
      className={cn("grid gap-1.5", className)}
    >
      <Label
        htmlFor={field.fieldId}
        className={cn(sizes.label, "text-muted-foreground")}
      >
        {label}
      </Label>
      <DateField
        id={field.fieldId}
        value={field.value}
        label={label}
        invalid={field.invalid}
        describedBy={field.invalid ? field.errorId : undefined}
        className={sizes.input}
        onSelect={field.setValue}
      />
      {field.invalid ? (
        <FieldError id={field.errorId} error={field.error} />
      ) : null}
    </div>
  );
}
