// WHAT YOU HAVE DONE, kept between visits.
//
// The game has an end to its economy: three upgrades and a lock-up come to about $33,000, and
// after that money goes back to being a number that only goes up. Records are what a game of this
// shape has instead of an ending - not a score, which is one number nobody can beat by playing
// differently, but a handful of bests that each ask for a different kind of drive.
//
// FOUR, AND NO MORE. A wall of statistics is a wall nobody reads; four lines are four things you
// might set out to beat tonight. Each one also answers a different question - how fast, how well,
// how long you lasted, and how much in total - so none of them is beaten by the same run.
export const RECORDS = [
  { key: 'sprint',   name: 'BEST SPRINT',    unit: 's',  lower: true },
  { key: 'delivery', name: 'BIGGEST JOB',    unit: '$' },
  { key: 'chase',    name: 'LONGEST CHASE',  unit: 's' },
  { key: 'earned',   name: 'EARNED IN ALL',  unit: '$' },
]

export function makeRecords(saved) {
  const r = {}
  for (const spec of RECORDS) {
    const v = saved && saved[spec.key]
    r[spec.key] = Number.isFinite(v) ? v : null
  }
  return r
}

// Offer a value to a record. Returns true if it beat the old one, so the game can say so.
//
// LOWER IS BETTER FOR A TIME and higher for everything else, which is the one place this could go
// quietly wrong: a best sprint that only ever goes up is not a record, it is a worst.
export function offer(records, key, value) {
  if (!Number.isFinite(value)) return false
  const spec = RECORDS.find(s => s.key === key)
  if (!spec) return false
  const old = records[key]
  const better = old === null || (spec.lower ? value < old : value > old)
  if (better) records[key] = value
  return better
}

// `earned` is a running total rather than a best, so it adds instead of competing.
export function addEarned(records, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return
  records.earned = (records.earned || 0) + amount
}

export function format(spec, value) {
  if (value === null || value === undefined) return '-'
  if (spec.unit === '$') return '$' + Math.round(value).toLocaleString('en-US')
  return Math.round(value) + 's'
}
