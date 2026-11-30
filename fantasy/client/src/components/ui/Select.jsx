import { useId } from 'react'
import { FiChevronDown } from 'react-icons/fi'

export default function Select({ label, options = [], value, defaultValue, onChange, className, ...rest }) {
  const id = useId()
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className ?? ''}`}>
      {label && <label htmlFor={id} className="text-label text-ink-muted">{label}</label>}
      <div className="relative">
        <select
          id={id}
          value={value}
          defaultValue={defaultValue}
          onChange={onChange}
          className="h-10 w-full cursor-pointer appearance-none rounded-md border border-border-control bg-surface pr-9 pl-3 text-[14px] leading-5 text-ink"
          {...rest}
        >
          {options.map((o) => {
            const v = typeof o === 'string' ? o : o.value
            return <option key={v} value={v}>{typeof o === 'string' ? o : o.label}</option>
          })}
        </select>
        <FiChevronDown size={14} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
      </div>
    </div>
  )
}
