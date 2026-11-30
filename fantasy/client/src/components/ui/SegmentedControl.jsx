import { useState } from 'react'
import { cx } from './cx'

export default function SegmentedControl({ options, value, defaultValue, onChange, label, accent = true }) {
  const [inner, setInner] = useState(defaultValue ?? options[0]?.value)
  const current = value ?? inner
  const pick = (v) => {
    if (value == null) setInner(v)
    onChange?.(v)
  }
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex gap-0.5 rounded-md bg-surface-sunken p-[3px]">
      {options.map((o) => {
        const on = o.value === current
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => pick(o.value)}
            className={cx(
              'h-8 rounded-[6px] px-3 text-label',
              on
                ? cx(
                    'bg-surface font-semibold text-ink',
                    accent
                      ? 'shadow-[var(--shadow-sm),inset_0_-2px_0_var(--volt-strong)]'
                      : 'shadow-[var(--shadow-sm),inset_0_-2px_0_var(--border-control)]',
                  )
                : 'bg-transparent text-ink-muted hover:text-ink',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
