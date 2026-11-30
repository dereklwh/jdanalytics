import { forceCollide, forceSimulation, forceX, forceY } from 'd3-force'

// Nudge overlapping bubbles apart while keeping each one as close to its true position as possible.
// Input nodes need { x, y, r }; returns copies with x/y adjusted and tx/ty holding the true spot.
export function spreadBubbles(nodes, bounds, gap = 1.5) {
  const sim = nodes.map((n) => ({ ...n, tx: n.x, ty: n.y }))
  const simulation = forceSimulation(sim)
    .force('x', forceX((d) => d.tx).strength(0.4))
    .force('y', forceY((d) => d.ty).strength(0.4))
    .force('collide', forceCollide((d) => d.r + gap).iterations(3))
    .stop()
  for (let i = 0; i < 200; i += 1) simulation.tick()
  return sim.map((d) => ({
    ...d,
    x: clamp(d.x, bounds.left + d.r, bounds.right - d.r),
    y: clamp(d.y, bounds.top + d.r, bounds.bottom - d.r),
  }))
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
