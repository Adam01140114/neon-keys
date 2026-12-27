// WHAT CARRIES OVER, as one list.
//
// The save was written in one place and read in eight others, as separate variables - money,
// muted, musicOff, upgrades, coached, lockup, records, and the car in the lock-up. Nothing held
// the two halves together, so adding a setting and forgetting to write it, or writing it and
// forgetting to read it back, leaves a preference that silently stops persisting. Nobody files
// that bug: they just find the sound on again tomorrow and assume they imagined turning it off.
//
// This is the list, and `fields` is what a check can walk to prove the round trip.
export const SAVE_KEY = 'neonkeys.v1'

// Each field says how to read it back safely, because a save on disk is untrusted input: it may
// be from an older version, hand-edited, or truncated.
export const FIELDS = {
  money:    { read: v => Number.isFinite(v) ? v : 1250, sample: 4200 },
  muted:    { read: v => !!v, sample: true },
  musicOff: { read: v => !!v, sample: true },
  coached:  { read: v => !!v, sample: true },
  tipped:   { read: v => !!v, sample: true },
  lockup:   { read: v => !!v, sample: true },
  up:       { read: v => Object.assign({ engine: 0, tyres: 0, plating: 0 }, v || {}),
              sample: { engine: 2, tyres: 1, plating: 3 } },
  records:  { read: v => v || {}, sample: { sprint: 41, delivery: 1000, chase: 15, earned: 9000 } },
  car:      { read: v => (v && v.body) ? v : null, sample: { body: 'van', paint: '#4aa35c', hp: 72 } },
  // THE MISSIONS YOU HAVE FINISHED, which were not saved at all. Collect Brian's rent, close the
  // tab, come back - and he offers you the rent again, with the sugar run locked behind it as
  // though you had never been. The one piece of actual progress in the game was the one piece
  // not written down. An array of ids, filtered to strings, because a save is untrusted input.
  missions: { read: v => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [],
              sample: ['rent'] },
  // and what you were holding, so the wheel is where you left it
  weapon:   { read: v => typeof v === 'string' ? v : null, sample: 'smg' },
}

// Read a whole save, every field defended. An unreadable save is a new game rather than a crash.
export function load(raw) {
  let saved = {}
  try { saved = JSON.parse(raw || '{}') || {} } catch (_) { saved = {} }
  const out = {}
  for (const [k, f] of Object.entries(FIELDS)) out[k] = f.read(saved[k])
  return out
}

// And write one. Takes the same shape it returns, so a round trip is the identity.
export function dump(state) {
  const out = {}
  for (const k of Object.keys(FIELDS)) out[k] = state[k]
  return JSON.stringify(out)
}
