// THE WATCHDOG: the check suite's invariants, asserted while the game is actually being played.
//
// It exists because the headless checks were green on a bug that a minute of real play showed
// immediately. They test the pieces; this tests the combination, which is where the last several
// faults have lived - a car shoving a pedestrian into the flee state that skipped the walls, a
// car in the sea that you got out of before it sank. No unit check reproduces either, because
// neither is one system misbehaving. Both are two systems meeting.
//
// IT IS OFF UNLESS YOU ASK FOR IT: load the game with ?watch and it runs. Nothing in it draws or
// changes the game, so a session with it on is the same session with it off plus a tally.
//
// WHAT BELONGS HERE: anything that should be true at EVERY moment, no matter what the player has
// just done. Not "the payout is right" - that is a check. "Nobody is standing inside a wall" is
// the shape, because no sequence of inputs should ever make it false.
export function makeWatchdog(g, deps) {
  // maxWanted comes in rather than being typed here: this read `> 5` and the sixth star has
  // been real since this morning, so the watchdog would have cried foul on correct play at
  // the top of a chase. A watchdog that is wrong about the rules teaches you to ignore it.
  const { surfaceAt, pushOut, tuning, maxWanted = 6 } = deps
  const fails = Object.create(null)
  let frames = 0, since = 0
  const note = k => { fails[k] = (fails[k] || 0) + 1 }

  function tick(dt) {
    since += dt
    if (since < .1) return          // ten times a second is plenty and keeps it out of the way
    since = 0
    frames++
    const me = g.player, foot = g.foot

    for (const [name, v] of [['x', me.x], ['z', me.z], ['v', me.v], ['a', me.a]])
      if (!Number.isFinite(v)) note('the player car went NaN on ' + name)
    if (foot && (!Number.isFinite(foot.x) || !Number.isFinite(foot.z))) note('the player on foot went NaN')

    if (foot && !g.inCar && surfaceAt(foot.x, foot.z) === 'water') note('the player is standing on water')
    if (foot && !g.inCar && pushOut(foot.x, foot.z, 0)) note('the player is standing inside a building')

    for (const c of g.traffic || []) if (c.live && surfaceAt(c.x, c.z) === 'water') note('traffic in the sea')
    for (const p of g.police || []) if (p.live && surfaceAt(p.x, p.z) === 'water') note('police in the sea')
    for (const w of g.walkers || []) if (w.live) {
      if (surfaceAt(w.x, w.z) === 'water') note('a pedestrian in the sea')
      if (pushOut(w.x, w.z, 0)) note('a pedestrian inside a building')
    }

    if (g.money < 0) note('money went negative')
    if (g.wanted < 0 || g.wanted > maxWanted) note(`the wanted level left 0-${maxWanted}`)

    // THE PLANE, which did not exist when this file was written. It can go NaN like anything
    // else, and a plane below the sea or buried in the island is a thing you can fly into and
    // never come out of.
    if (g.plane) {
      for (const k of ['x', 'z', 'y', 'v', 'a'])
        if (!Number.isFinite(g.plane[k])) note('the plane went NaN on ' + k)
      if (g.plane.y < -1) note('the plane is below the ground')
      if (g.plane.y > 200) note('the plane left the sky')
    }

    // A MISSION THAT CANNOT BE FINISHED. Every one of those found today looked exactly like
    // this from the outside: a mission running, and nothing anywhere to go to.
    if (g.mission && g.missionHint && !g.missionMark) note('a mission is running with nowhere to go')
    if (g.sprint && g.sprint.at > g.sprint.gates.length) note('the sprint passed its last gate and kept going')

    // THE CAR YOU ARE DRIVING MATCHES WHAT YOU BOUGHT AND WHAT YOU STOLE. DRIVE is mutated from
    // one place and read by another, which is exactly the arrangement that once let the police
    // drive on the player's upgrades. If a steal, a purchase or a lock-up ever leaves the tuning
    // out of step with the body, this says so the moment it happens rather than when somebody
    // notices a van cornering like a sports car.
    if (tuning) {
      const t = tuning()
      if (Math.abs(t.actual - t.expected) > 1e-6)
        note(`the tuning says ${t.actual.toFixed(2)} and the body and upgrades say ${t.expected.toFixed(2)}`)
    }
  }

  const report = () => ({ frames, fails: { ...fails }, clean: Object.keys(fails).length === 0 })
  return { tick, report }
}
