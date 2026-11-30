import { useEffect, useId, useRef, useState } from 'react'
import { FiCheck, FiChevronDown } from 'react-icons/fi'
import { cx } from './cx'

const TRIGGER = 'h-10 w-full cursor-pointer appearance-none rounded-md border border-border-control bg-surface pr-9 pl-3 text-left text-[14px] leading-5 text-ink'

const normalize = (o) => (typeof o === 'string' ? { value: o, label: o } : o)

// Touch devices keep the OS picker (wheels on iOS, sheets on Android); pointers get the branded menu.
const prefersNative = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

// onChange receives an event-like { target: { value } } in both modes, matching a native <select>.
export default function Select({ label, options = [], value, defaultValue, onChange, className, disabled }) {
  const id = useId()
  const [native] = useState(prefersNative)
  const items = options.map(normalize)
  const [inner, setInner] = useState(defaultValue ?? items[0]?.value)
  const current = value ?? inner

  const emit = (v) => {
    if (value == null) setInner(v)
    onChange?.({ target: { value: v } })
  }

  return (
    <div className={cx('flex min-w-0 flex-col gap-1', className)}>
      {label && <label htmlFor={id} id={`${id}-label`} className="text-label text-ink-muted">{label}</label>}
      {native ? (
        <div className="relative">
          <select id={id} value={current} disabled={disabled} onChange={(e) => emit(e.target.value)} className={TRIGGER}>
            {items.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <Chevron />
        </div>
      ) : (
        <Listbox id={id} items={items} current={current} onPick={emit} disabled={disabled} />
      )}
    </div>
  )
}

function Chevron({ open }) {
  return (
    <FiChevronDown
      size={14}
      aria-hidden="true"
      className={cx('pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted transition-transform motion-reduce:transition-none', open && 'rotate-180')}
    />
  )
}

function Listbox({ id, items, current, onPick, disabled }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)
  const listRef = useRef(null)
  const typed = useRef({ text: '', at: 0 })
  const selectedIndex = Math.max(0, items.findIndex((o) => o.value === current))
  const selected = items[selectedIndex]

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  useEffect(() => {
    if (open) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const show = (index = selectedIndex) => {
    setActive(index)
    setOpen(true)
    requestAnimationFrame(() => listRef.current?.focus())
  }
  const close = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }
  const choose = (index) => {
    onPick(items[index].value)
    close()
  }

  // Type a few letters to jump to the first matching option, as a native select does.
  const jump = (key) => {
    const now = Date.now()
    typed.current = { text: (now - typed.current.at > 600 ? '' : typed.current.text) + key.toLowerCase(), at: now }
    const hit = items.findIndex((o) => String(o.label).toLowerCase().startsWith(typed.current.text))
    return hit
  }

  const onButtonKey = (e) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      show()
    } else if (e.key.length === 1) {
      const hit = jump(e.key)
      if (hit >= 0) onPick(items[hit].value)
    }
  }

  const onListKey = (e) => {
    const last = items.length - 1
    const moves = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last }
    if (e.key in moves) {
      e.preventDefault()
      setActive(moves[e.key])
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(active)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'Tab') {
      setOpen(false)
    } else if (e.key.length === 1) {
      const hit = jump(e.key)
      if (hit >= 0) setActive(hit)
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={onButtonKey}
        className={cx(TRIGGER, 'truncate', open && 'border-volt-strong')}
      >
        {selected?.label}
      </button>
      <Chevron open={open} />
      {open && (
        <ul
          ref={listRef}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={`${id}-label`}
          aria-activedescendant={`${id}-opt-${active}`}
          onKeyDown={onListKey}
          className="select-menu absolute top-full right-0 left-0 z-30 mt-1 max-h-72 min-w-max overflow-auto rounded-md border border-border bg-surface p-1 shadow-md outline-none"
        >
          {items.map((o, i) => {
            const isSelected = i === selectedIndex
            return (
              <li
                key={o.value}
                id={`${id}-opt-${i}`}
                data-index={i}
                role="option"
                aria-selected={isSelected}
                onPointerMove={() => setActive(i)}
                onClick={() => choose(i)}
                className={cx(
                  'flex h-9 cursor-pointer items-center gap-2 rounded-[6px] pr-3 pl-2 text-[14px] leading-5 whitespace-nowrap',
                  i === active ? 'bg-volt-soft text-ink' : 'text-ink',
                  isSelected && 'font-semibold',
                )}
              >
                <FiCheck size={14} aria-hidden="true" className={cx('shrink-0 text-volt-strong', !isSelected && 'invisible')} />
                {o.label}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
