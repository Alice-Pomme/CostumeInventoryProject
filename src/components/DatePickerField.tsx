"use client";

import { useRef } from "react";
import { Calendar } from "lucide-react";
import { TextInput } from "@/components/ui";

type Props = {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  min?: string;
  id?: string;
  name?: string;
  "aria-label"?: string;
};

/**
 * Date field that opens the native calendar when the control is clicked.
 */
export function DatePickerField({
  value,
  onChange,
  required,
  min,
  id,
  name,
  "aria-label": ariaLabel,
}: Props) {
  const ref = useRef<HTMLInputElement>(null);

  function openPicker() {
    const el = ref.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === "function") {
        el.showPicker();
        return;
      }
    } catch {
      /* fall through */
    }
    el.focus();
    el.click();
  }

  return (
    <div className="relative">
      <TextInput
        ref={ref}
        id={id}
        name={name}
        type="date"
        required={required}
        min={min}
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        onClick={openPicker}
        className="w-full cursor-pointer pr-10"
      />
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-center text-zinc-500"
        onClick={openPicker}
      >
        <Calendar className="h-4 w-4" />
      </button>
    </div>
  );
}
