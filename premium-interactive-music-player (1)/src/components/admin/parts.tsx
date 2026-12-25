"use client";
import { useId, useState, type ComponentProps, type ReactNode } from "react";

export function TextField({ label, ...input }: { label: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="field" autoComplete="off" {...input} />
    </div>
  );
}

export function Switch({ label, hint, checked, onChange }: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6 py-2">
      <span id={id}>
        <span className="block font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-sm leading-7 text-ink-2">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        className="switch"
        aria-checked={checked}
        aria-labelledby={id}
        onClick={() => onChange(!checked)}
      />
    </div>
  );
}

export function Slider({ label, value, max, unit, onChange }: {
  label: string;
  value: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="py-2">
      <label htmlFor={id} className="mb-1 flex justify-between font-medium">
        {label}
        <span className="text-ink-2">{unit}</span>
      </label>
      <input
        id={id}
        type="range"
        dir="ltr"
        className="range w-full"
        min={0}
        max={max}
        value={value}
        style={{ "--fill": `${(value / max) * 100}%` } as React.CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

/** Asks for a second press instead of opening a dialog. */
export function ConfirmButton({ children, question, onConfirm }: {
  children: ReactNode;
  question: string;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-danger"
      onBlur={() => setAsking(false)}
      onClick={() => {
        if (asking) onConfirm();
        setAsking(!asking);
      }}
    >
      {asking ? question : children}
    </button>
  );
}
