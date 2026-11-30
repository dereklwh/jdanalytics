import { FiSearch } from 'react-icons/fi'

export default function SearchInput({ placeholder = 'Search players', value, defaultValue, onChange, label, className, ...rest }) {
  return (
    <label className={`relative flex w-full items-center ${className ?? ''}`}>
      <FiSearch size={16} className="pointer-events-none absolute left-3 text-ink-subtle" aria-hidden="true" />
      <input
        type="search"
        placeholder={placeholder}
        value={value}
        defaultValue={defaultValue}
        onChange={onChange}
        aria-label={label ?? placeholder}
        className="h-11 w-full rounded-md border border-border-control bg-surface pr-4 pl-10 text-body text-ink placeholder:text-ink-subtle"
        {...rest}
      />
    </label>
  )
}
