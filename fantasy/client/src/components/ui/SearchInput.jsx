import { FiSearch } from 'react-icons/fi'
import { cx } from './cx'

export default function SearchInput({
  placeholder = 'Search players', value, defaultValue, onChange, label, size = 'md', trailing, className, ...rest
}) {
  const lg = size === 'lg'
  return (
    <label className={cx('relative flex w-full items-center', className)}>
      <FiSearch size={lg ? 20 : 16} className={cx('pointer-events-none absolute text-ink-subtle', lg ? 'left-5' : 'left-3')} aria-hidden="true" />
      <input
        type="search"
        placeholder={placeholder}
        value={value}
        defaultValue={defaultValue}
        onChange={onChange}
        aria-label={label ?? placeholder}
        className={cx(
          'w-full rounded-md border border-border-control bg-surface text-ink placeholder:text-ink-subtle',
          lg ? 'h-14 rounded-lg pl-13 text-body-lg' : 'h-11 pl-10 text-body',
          trailing ? 'pr-20' : 'pr-4',
        )}
        {...rest}
      />
      {trailing && <span className="pointer-events-none absolute right-5 text-label text-ink-subtle">{trailing}</span>}
    </label>
  )
}
