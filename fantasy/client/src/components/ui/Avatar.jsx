import { useState } from 'react'
import { cx } from './cx'

const initials = (name) => (name ?? '').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase()

export default function Avatar({ src, name, className = 'size-10 text-label' }) {
  const [failed, setFailed] = useState(null)
  if (src && failed !== src) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setFailed(src)}
        className={cx('shrink-0 rounded-full bg-surface-sunken object-cover', className)}
      />
    )
  }
  return (
    <span aria-hidden="true" className={cx('grid shrink-0 place-items-center rounded-full bg-ink font-display font-bold text-bg', className)}>
      {initials(name)}
    </span>
  )
}
