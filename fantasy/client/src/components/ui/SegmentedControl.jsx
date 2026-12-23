import { useState } from 'react'
import { cx } from './cx'

export default function SegmentedControl({ options, value, defaultValue, onChange, label, accent = true }) {
  const [inner, setInner] = useState(defaultValue ?? options[0]?.value)
  const current = value ?? inner
  const pick = (v) => {
    if (value == null) setInner(v)
    onChange?.(v)
  }
  const checked = options.findIndex((o) => o.value === current)
  // One tab stop for the group; the arrows move and choose, as radio buttons do.
  const onKeyDown = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const radios = [...e.currentTarget.querySelectorAll('[role="radio"]')]
    const next = (radios.indexOf(e.target) + step + radios.length) % radios.length
    radios[next].focus()
    pick(options[next].value)
  }
  return (
    <div role="radiogroup" onKeyDown={onKeyDown} aria-label={label} className="inline-flex gap-0.5 rounded-md bg-surface-sunken p-[3px]">
      {options.map((o, i) => {
        const on = o.value === current
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (checked === -1 && i === 0) ? 0 : -1}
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
