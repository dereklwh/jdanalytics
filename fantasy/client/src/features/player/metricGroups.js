import { formatMetric } from '../../utils/format'

const PEERS = { F: 'forwards', D: 'defence', G: 'goalies' }
export const peerName = (group) => PEERS[group] ?? 'skaters'

// Metric catalogue entries grouped under their headings, in the order the API sends them.
export function groupMeta(catalogue = []) {
  const groups = new Map()
  for (const meta of catalogue) {
    if (!groups.has(meta.group)) groups.set(meta.group, [])
    groups.get(meta.group).push(meta)
  }
  return [...groups]
}

// The plain-English definition, plus what the reader needs to judge the number.
export function describeMetric(meta, average, group) {
  const parts = [meta.description]
  if (meta.neutral) parts.push('Neither good nor bad: 100 means the most.')
  if (average != null) parts.push(`Average for qualified ${peerName(group)}: ${formatMetric(average, meta.format)}.`)
  return parts.join(' ')
}
