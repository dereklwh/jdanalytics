// Cell shading for a percentile: blue above the middle, orange below, stronger the further out.
export function heatStyle(percentile) {
  if (percentile == null || Number.isNaN(Number(percentile))) return undefined
  const distance = Math.max(-50, Math.min(50, percentile - 50))
  const color = distance < 0 ? 'var(--data-2)' : 'var(--data-1)'
  const mix = Math.round((Math.abs(distance) / 50) * 34)
  return { backgroundColor: `color-mix(in srgb, ${color} ${mix}%, transparent)` }
}
