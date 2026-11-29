"use client";

/** Two or three ways to look at or fill in the same thing, as a row of pressed buttons. */
export default function SegmentedChoice<Value extends string>({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly (readonly [Value, string])[];
  value: Value;
  disabled?: boolean;
  onChange: (value: Value) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-full border border-[var(--color-border)] bg-[var(--color-glass-subtle)] p-1">
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          disabled={disabled}
          onClick={() => onChange(option)}
          className={`min-h-8 rounded-full px-3.5 text-xs font-semibold transition duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 disabled:cursor-not-allowed ${value === option ? "bg-[var(--color-surface-panel)] text-text-primary shadow-e1" : "text-text-muted hover:text-text-secondary"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
