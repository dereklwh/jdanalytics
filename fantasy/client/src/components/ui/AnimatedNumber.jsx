import { useTweened } from '../../hooks/useTweened'

const NUMBER = /(\d*\.?\d+)/

// Counts every number inside a value to its new figure, keeping the original format
// (decimals, a leading-dot ".912", separators like "28-20-6").
export default function AnimatedNumber({ value }) {
  const parts = String(value ?? '').split(NUMBER)
  const targets = parts.filter((_, i) => i % 2 === 1).map(Number)
  const shown = useTweened(targets)

  let n = 0
  return parts
    .map((part, i) => {
      if (i % 2 === 0) return part
      const decimals = part.includes('.') ? part.split('.')[1].length : 0
      const text = shown[n++].toFixed(decimals)
      return part.startsWith('.') ? text.replace(/^0/, '') : text
    })
    .join('')
}
