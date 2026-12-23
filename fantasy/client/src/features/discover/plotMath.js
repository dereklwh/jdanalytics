export function niceTicks(lo, hi, count = 5) {
  if (hi === lo) return niceTicks(lo - 1, hi + 1, count)
  const raw = (hi - lo) / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= raw) * power
  const ticks = []
  for (let t = Math.ceil(lo / step) * step; t <= hi + step * 1e-6; t += step) ticks.push(Number(t.toFixed(6)))
  return ticks
}

export function spread(values) {
  const mean = values.reduce((sum, v) => sum + v, 0) / (values.length || 1)
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length || 1)
  return { mean, sd: Math.sqrt(variance) || 1 }
}

export function domain(values) {
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const pad = (hi - lo) * 0.06 || 1
  return [lo - pad, hi + pad]
}

const CHAR = 6.4
const LINE = 14

// Greedy label placement: each name takes the first free side of its dot, or is left off.
export function placeLabels(points, bounds, taken = []) {
  const boxes = [...taken]
  const placed = []
  const free = (b) =>
    b.x >= bounds.left && b.x + b.w <= bounds.right && b.y >= bounds.top && b.y + b.h <= bounds.bottom
    && !boxes.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y)
  for (const point of points) {
    const w = point.text.length * CHAR
    const spots = [
      [point.x + 8, point.y - LINE / 2], [point.x - 8 - w, point.y - LINE / 2],
      [point.x - w / 2, point.y - 9 - LINE], [point.x - w / 2, point.y + 9],
    ]
    const box = spots.map(([x, y]) => ({ x, y, w, h: LINE })).find(free)
    if (!box) continue
    boxes.push(box)
    placed.push({ ...point, box })
  }
  return placed
}
