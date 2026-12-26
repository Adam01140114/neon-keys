// SOUND, SYNTHESISED, WITH NO AUDIO FILES.
//
// The same decision the art made: a thing's sound is a function of what it is doing, not a clip
// somebody recorded. An engine note is an oscillator whose pitch follows the speed, a siren is two
// tones alternating, a crunch is a burst of noise through a falling filter. Nothing to download,
// nothing to keep in sync with the code, and the engine can rev continuously rather than crossfade
// between four recordings of a car.
//
// A BROWSER WILL NOT MAKE A SOUND UNTIL THE PLAYER HAS TOUCHED IT. That is not a bug to work
// around, it is the rule, and the common mistake is building the whole graph at load - which
// leaves a suspended AudioContext and an engine note that never starts even after the first tap,
// because nothing resumed it. The context is created on the first input and resumed on every one.

export function makeAudio() {
  let ctx = null, master = null, engine = null, engGain = null, lp = null
  let siren = null, sirenGain = null, sirenT = 0
  let on = true

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return }
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    ctx = new AC()
    master = ctx.createGain(); master.gain.value = .5; master.connect(ctx.destination)

    // THE ENGINE: a sawtooth for the body of the note and a square an octave down for the weight,
    // both through one low-pass that opens with the revs. One filter rather than two, because the
    // thing you hear when a car accelerates is the top end arriving, and that is what a filter
    // opening sounds like.
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; lp.Q.value = 2
    engGain = ctx.createGain(); engGain.gain.value = 0
    engine = []
    for (const [type, mul, lvl] of [['sawtooth', 1, .5], ['square', .5, .32], ['sawtooth', 2.01, .12]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = 60 * mul
      const g = ctx.createGain(); g.gain.value = lvl
      o.connect(g); g.connect(lp); o.start()
      engine.push({ o, mul })
    }
    lp.connect(engGain); engGain.connect(master)

    // THE SIREN: two tones, swapped on a timer rather than swept. A swept siren is a European one;
    // the two-tone yelp is what an American town sounds like, which is the town this is.
    const so = ctx.createOscillator(); so.type = 'square'; so.frequency.value = 760
    sirenGain = ctx.createGain(); sirenGain.gain.value = 0
    so.connect(sirenGain); sirenGain.connect(master); so.start()
    siren = so

    // the music sits on its own gain so it can duck without touching anything else
    musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(master)
    nextNote = ctx.currentTime + .1
  }

  // ------------------------------------------------------------------------------- THE MUSIC
  //
  // Synthesised like everything else, for the same reason: a loop nobody downloads, that cannot
  // fall out of step with the game, and that can change with what is happening.
  //
  // SCHEDULED AHEAD OF TIME, NOT ON THE FRAME LOOP. This is the one thing that decides whether
  // music in a browser game sounds like music or like a stutter. requestAnimationFrame is not a
  // clock - it drifts, it pauses in a background tab, and a sixteenth note placed by it lands
  // wherever the frame happened to be. Every note here is given an exact time on the AUDIO
  // clock, a second ahead, so the rhythm is sample-accurate no matter what the renderer does.
  //
  // Two voices and nothing else: a bass pulse on the root and an arpeggio over it. A minor key,
  // the bass an octave below middle, the arp thin and short so it sits above an engine note
  // rather than fighting it.
  const BPM = 104
  const STEP = 60 / BPM / 4                  // a sixteenth
  // Am - F - C - G, the four chords this entire genre is built on, as semitone offsets from A
  const CHORDS = [[0, 3, 7], [-4, 0, 5], [-9, -5, 0], [-2, 2, 7]]
  const ROOT = 110                           // A2
  const hz = semi => ROOT * Math.pow(2, semi / 12)
  let musicGain = null, nextNote = 0, step = 0, musicOn = true

  function note(type, f, at, dur, level, dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level, at + .008)
    g.gain.setTargetAtTime(0, at + dur * .5, dur * .3)
    o.connect(g); g.connect(dest)
    o.start(at); o.stop(at + dur + .2)
  }

  // Called every frame; does nothing most of them. It only ever looks at the audio clock.
  function music(dt, intensity) {
    if (!ctx || !musicGain) return
    musicGain.gain.setTargetAtTime(musicOn ? (.16 + intensity * .06) : 0, ctx.currentTime, .4)
    if (!musicOn) { nextNote = Math.max(nextNote, ctx.currentTime); return }
    const ahead = ctx.currentTime + 1
    if (nextNote < ctx.currentTime) nextNote = ctx.currentTime + .05
    while (nextNote < ahead) {
      const bar = Math.floor(step / 16) % CHORDS.length
      const ch = CHORDS[bar]
      const s = step % 16
      // the bass: root on the beat, and a push on the and of two, which is the whole pulse
      if (s % 4 === 0 || s === 6)
        note('square', hz(ch[0] - 12), nextNote, STEP * 2.6, .22, musicGain)
      // the arp: up through the chord in eighths, with a gap on the fourth beat so the bar breathes
      if (s % 2 === 0 && s < 14) {
        const n = ch[(s / 2) % ch.length] + (s >= 8 ? 12 : 0)
        note('sawtooth', hz(n + 12), nextNote, STEP * 1.4, .085, musicGain)
      }
      // ONE EXTRA VOICE WHEN THE HEAT IS ON, rather than a different track. A second track that
      // swaps in on a chase has to be crossfaded and always lands on the wrong beat; a voice that
      // joins the one already playing arrives in time because it IS the same bar.
      if (intensity > .5 && s % 8 === 4)
        note('triangle', hz(ch[2] + 12), nextNote, STEP * 3, .07 * intensity, musicGain)
      nextNote += STEP
      step++
    }
  }

  // a short burst of filtered noise - the crunch, and the tyre chirp, which are the same event at
  // different lengths and pitches
  function burst(dur, freq, level) {
    if (!ctx || !on) return
    const n = ctx.sampleRate * dur | 0
    const buf = ctx.createBuffer(1, n, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
    const src = ctx.createBufferSource(); src.buffer = buf
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.1
    const g = ctx.createGain(); g.gain.value = level
    g.gain.setTargetAtTime(0, ctx.currentTime + dur * .4, dur * .3)
    src.connect(f); f.connect(g); g.connect(master); src.start()
  }

  return {
    start,
    get ready() { return !!ctx && ctx.state === 'running' },
    mute(v) { on = !v; if (master) master.gain.setTargetAtTime(on ? .5 : 0, ctx.currentTime, .02) },

    // Called every frame. `rev` is 0..1, and it is deliberately NOT speed: a car at a standstill
    // with the throttle down is screaming, and a car coasting at 30 is quiet. Taking the note from
    // speed alone is the thing that makes a game's engine sound like a sewing machine.
    drive(rev, moving, inCar, dt) {
      if (!ctx || !on) return
      const t = ctx.currentTime
      const hz = 42 + rev * 150
      for (const e of engine) e.o.frequency.setTargetAtTime(hz * e.mul, t, .06)
      lp.frequency.setTargetAtTime(300 + rev * 2600, t, .08)
      engGain.gain.setTargetAtTime(inCar ? (.10 + rev * .16) : 0, t, .1)
    },

    // the siren yelps while anything is chasing, and its level falls off with the nearest car's
    // distance - which is how you hear that you have lost them before you can see it
    police(nearest, dt) {
      if (!ctx || !on || !siren) return
      const t = ctx.currentTime
      const close = nearest == null ? 0 : Math.max(0, 1 - nearest / 70)
      sirenGain.gain.setTargetAtTime(close * .055, t, .15)
      if (close > .02) {
        sirenT += dt
        if (sirenT > .42) { sirenT = 0; siren.frequency.setTargetAtTime(siren.frequency.value > 700 ? 560 : 820, t, .01) }
      }
    },

    // WHAT THE GRAPH IS ACTUALLY DOING. Sound is the one part of a game nobody can check by
    // looking, and a screenshot says nothing about it - so the state is readable instead. Without
    // this the only available verification is "no errors in the console", which is equally true of
    // an engine that is silent.
    state() {
      if (!ctx) return null
      return {
        running: ctx.state === 'running',
        engineHz: +engine[0].o.frequency.value.toFixed(1),
        filterHz: +lp.frequency.value.toFixed(0),
        engineGain: +engGain.gain.value.toFixed(3),
        sirenHz: +siren.frequency.value.toFixed(0),
        sirenGain: +sirenGain.gain.value.toFixed(4),
        master: +master.gain.value.toFixed(2),
      }
    },

    crunch(hard) { burst(.3 + hard * .3, 160 + hard * 140, .25 + hard * .35) },
    scrape() { burst(.12, 1800, .06) },

    // the loop, and the one switch that turns it off without silencing the game
    music,
    setMusic(v) { musicOn = !!v },
    get musicOn() { return musicOn },

    // PAID. Two notes a fifth apart, the second a beat after the first - the shortest phrase that
    // reads as "that went well" rather than as a beep. Money arriving was silent until now, which
    // meant the single most rewarding event in the game was the one thing you could not hear.
    paid(big = 0) {
      if (!ctx || !on) return
      const t0 = ctx.currentTime
      const notes = [[0, 660], [.11, 990], [.24, 1320]]
      for (const [when, hz] of notes.slice(0, big ? 3 : 2)) {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz
        const g = ctx.createGain()
        g.gain.setValueAtTime(0, t0 + when)
        g.gain.linearRampToValueAtTime(.16, t0 + when + .012)
        g.gain.setTargetAtTime(0, t0 + when + .05, .06)
        o.connect(g); g.connect(master); o.start(t0 + when); o.stop(t0 + when + .4)
      }
    },
  }
}
