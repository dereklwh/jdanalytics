// Attacking half in feet. Data: shooter attacks +x, net at (89, 0), +y is the shooter's left.
// Drawing: net at the top, so svgX = -y and svgY = 100 - x.
export const toSvg = (x, y) => [-y, 100 - x]
export const fromSvg = (sx, sy) => [100 - sy, -sx]

export const VIEW = { x: -43.5, y: -1, width: 87, height: 102 }

export const BOARDS = 'M-42.5 100V28A28 28 0 0 1 -14.5 0H14.5A28 28 0 0 1 42.5 28V100Z'
export const CREASE = 'M-4 11V15.47A6 6 0 0 0 4 15.47V11'
export const GOAL_LINE_HALF = 36.75 // where the goal line meets the 28 ft corner arc

// Named areas, as [x0, x1, y0, y1] in data feet, with where each label sits.
export const ZONES = [
  { id: 'netFront', label: 'Net front', box: [74, 89, -9, 9], at: [81, 0] },
  { id: 'slot', label: 'Slot', box: [54, 74, -9, 9], at: [64, 0] },
  { id: 'leftCircle', label: 'Left circle', box: [54, 89, 9, 42.5], at: [69, 23] },
  { id: 'rightCircle', label: 'Right circle', box: [54, 89, -42.5, -9], at: [69, -23] },
  { id: 'centrePoint', label: 'Centre point', box: [25, 54, -14, 14], at: [39.5, 0] },
  { id: 'leftPoint', label: 'Left point', box: [25, 54, 14, 42.5], at: [39.5, 28] },
  { id: 'rightPoint', label: 'Right point', box: [25, 54, -42.5, -14], at: [39.5, -28] },
  { id: 'behind', label: 'Behind the net', box: [89, 100, -42.5, 42.5], at: [95, 20], small: true },
  { id: 'outside', label: 'Outside the zone', box: [0, 25, -42.5, 42.5], at: [12, 0] },
]

export function zoneOf(x, y) {
  let id
  if (x > 89) id = 'behind'
  else if (x < 25) id = 'outside'
  else if (x <= 54) id = Math.abs(y) <= 14 ? 'centrePoint' : y > 0 ? 'leftPoint' : 'rightPoint'
  else if (Math.abs(y) <= 9) id = x > 74 ? 'netFront' : 'slot'
  else id = y > 0 ? 'leftCircle' : 'rightCircle'
  return ZONES.find((z) => z.id === id)
}

export function zoneStats(shots) {
  const rows = new Map(ZONES.map((z) => [z.id, { ...z, shots: 0, goals: 0 }]))
  for (const s of shots) {
    const row = rows.get(zoneOf(s.x, s.y).id)
    row.shots += 1
    if (s.result === 'goal') row.goals += 1
  }
  return [...rows.values()].map((r) => ({ ...r, share: shots.length ? r.shots / shots.length : null }))
}

// Heat bins: the league density's grid, so a player and the league are compared like for like.
export function heatGrid(shots, density, playerHours) {
  const size = density?.cell_ft ?? 5
  const compare = Boolean(density?.cells?.length && density.skater_hours > 0 && playerHours > 0)
  const x0 = density?.cells?.[0]?.[0] ?? 27.5
  const y0 = density?.cells?.[0]?.[1] ?? 0
  const snap = (v, origin) => Math.round((v - origin) / size) * size + origin
  const key = (x, y) => `${x},${y}`
  const mine = new Map()
  const league = new Map()
  for (const s of shots) {
    if (s.result === 'block' || (compare && s.x < 25)) continue
    const k = key(snap(s.x, x0), snap(s.y, y0))
    mine.set(k, (mine.get(k) ?? 0) + (compare ? 1 / playerHours : 1))
  }
  if (compare) {
    for (const [x, y, attempts] of density.cells) league.set(key(x, y), attempts / density.skater_hours)
  }

  // A 1-2-1 kernel over neighbouring bins, so one shot doesn't read as a hot spot.
  const smooth = (map, x, y) => {
    let sum = 0
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        sum += (map.get(key(x + dx * size, y + dy * size)) ?? 0) * (2 - Math.abs(dx)) * (2 - Math.abs(dy))
      }
    }
    return sum / 16
  }

  const cells = []
  const xStart = snap(compare ? 27.5 : 2.5, x0)
  for (let x = xStart; x <= 100; x += size) {
    for (let y = snap(-40, y0); y <= 42.5; y += size) {
      const value = smooth(mine, x, y) - (compare ? smooth(league, x, y) : 0)
      if (value) cells.push({ x, y, value })
    }
  }
  const reach = Math.max(...cells.map((c) => Math.abs(c.value)), 1e-9)
  return { compare, size, cells, reach, mine, league }
}

// Sum of the bins whose centre is within `radius` feet of a spot.
export function near(map, x, y, radius) {
  let sum = 0
  for (const [k, v] of map) {
    const [cx, cy] = k.split(',').map(Number)
    if (Math.hypot(cx - x, cy - y) <= radius) sum += v
  }
  return sum
}
