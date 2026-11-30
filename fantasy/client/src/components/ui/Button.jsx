import { Link } from 'react-router-dom'
import { cx } from './cx'

const VARIANTS = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  secondary: 'bg-surface text-ink border-border-control hover:bg-surface-sunken',
  volt: 'bg-volt text-ink-on-volt hover:brightness-95',
  ghost: 'bg-transparent text-ink hover:bg-surface-sunken',
}

const SIZES = {
  sm: 'h-8 px-3 text-[13px]',
  md: 'h-10 px-4 text-[14px]',
  lg: 'h-12 px-5 text-[16px]',
}

export default function Button({
  variant = 'primary',
  size = 'md',
  icon,
  disabled,
  type = 'button',
  onClick,
  href,
  as,
  className,
  children,
  ...rest
}) {
  const classes = cx(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent font-text font-semibold transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-45',
    VARIANTS[variant],
    SIZES[size],
    className,
  )
  const inner = (
    <>
      {icon && <span className="inline-flex" aria-hidden="true">{icon}</span>}
      {children}
    </>
  )
  if (href) {
    const Tag = as ?? Link
    const linkProps = Tag === Link ? { to: href } : { href }
    return <Tag {...linkProps} className={classes} onClick={onClick} {...rest}>{inner}</Tag>
  }
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={classes} {...rest}>
      {inner}
    </button>
  )
}
