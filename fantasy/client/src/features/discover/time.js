// Start time in the visitor's own zone, with the zone named.
export function gameTime(iso) {
  const date = new Date(iso)
  if (!iso || Number.isNaN(date.getTime())) return 'Time TBA'
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
}

// A bare YYYY-MM-DD is a calendar day, so it is read and shown in UTC.
export function longDate(day) {
  const date = new Date(day)
  if (!day || Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
}
