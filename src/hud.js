// THE HUD, DRAWN AT THE GAME'S OWN RESOLUTION.
//
// This is the one part that could easily have been HTML and absolutely must not be. A div with a
// web font on top of a 426x240 frame is SHARP - it is drawn at the window's real resolution, so
// its letters have smooth curved edges and sub-pixel spacing while everything behind them is made
// of hard 2x2 blocks. The mismatch is instant and it makes the game look like a mock-up of itself.
//
// So the HUD is a second 2D canvas, exactly 426x240, scaled up by the same CSS rule as the game,
// with every glyph drawn from a hand-built 3x5 pixel font. Three pixels wide is not a stylistic
// choice either: at this frame size a five-pixel font would put the money readout across a sixth
// of the screen.
//
// Laid out where the reference puts things: money top-right, wanted stars across the top, minimap
// bottom-left.

import { TOWN, surfaceAt } from './world.js'
// THE FRAME'S SIZE COMES FROM view.js. It was written here as 426 and 240, seventeen times, and
// nothing connected the two: widening the frame in view.js left the HUD drawing at the old size -
// squashed into the left of the picture with the money readout floating mid-screen - and the
// whole suite stayed green.
import { WIDTH, HEIGHT } from './view.js'
import { WANTED } from './crime.js'
import { WEAPONS, wheelAt, weaponOf } from './guns.js'

// A 3x5 FONT, as bitmasks. Each glyph is five rows of three bits, top row first. Only the
// characters a HUD needs - digits, money, a few words - because every one is drawn by hand and an
// alphabet nobody uses is an alphabet nobody checked.
const GLYPH = {
  '0': [0b111, 0b101, 0b101, 0b101, 0b111], '1': [0b010, 0b110, 0b010, 0b010, 0b111],
  '2': [0b111, 0b001, 0b111, 0b100, 0b111], '3': [0b111, 0b001, 0b111, 0b001, 0b111],
  '4': [0b101, 0b101, 0b111, 0b001, 0b001], '5': [0b111, 0b100, 0b111, 0b001, 0b111],
  '6': [0b111, 0b100, 0b111, 0b101, 0b111], '7': [0b111, 0b001, 0b010, 0b010, 0b010],
  '8': [0b111, 0b101, 0b111, 0b101, 0b111], '9': [0b111, 0b101, 0b111, 0b001, 0b111],
  '$': [0b011, 0b110, 0b011, 0b110, 0b010], ',': [0b000, 0b000, 0b000, 0b010, 0b100],
  ' ': [0, 0, 0, 0, 0],
  'M': [0b101, 0b111, 0b111, 0b101, 0b101], 'P': [0b111, 0b101, 0b111, 0b100, 0b100],
  'H': [0b101, 0b101, 0b111, 0b101, 0b101], 'K': [0b101, 0b110, 0b100, 0b110, 0b101],
  'E': [0b111, 0b100, 0b110, 0b100, 0b111], 'Y': [0b101, 0b101, 0b010, 0b010, 0b010],
  'S': [0b111, 0b100, 0b111, 0b001, 0b111], 'N': [0b101, 0b111, 0b111, 0b111, 0b101],
  'O': [0b111, 0b101, 0b101, 0b101, 0b111], 'W': [0b101, 0b101, 0b111, 0b111, 0b101],
  'A': [0b111, 0b101, 0b111, 0b101, 0b101], 'T': [0b111, 0b010, 0b010, 0b010, 0b010],
  'D': [0b110, 0b101, 0b101, 0b101, 0b110], 'R': [0b111, 0b101, 0b110, 0b101, 0b101],
  'I': [0b111, 0b010, 0b010, 0b010, 0b111], 'V': [0b101, 0b101, 0b101, 0b101, 0b010],
  // THE REST OF THE ALPHABET, added because "OLD TOWN" drew as "O D TOWN". The table had only the
  // letters the HUD happened to need when it was written, and a missing glyph here renders as a
  // BLANK rather than throwing - so the first district name containing an L silently lost it.
  // A partial alphabet is a bug waiting for its first word.
  'B': [0b110, 0b101, 0b110, 0b101, 0b110], 'C': [0b111, 0b100, 0b100, 0b100, 0b111],
  'F': [0b111, 0b100, 0b110, 0b100, 0b100], 'G': [0b111, 0b100, 0b101, 0b101, 0b111],
  'J': [0b001, 0b001, 0b001, 0b101, 0b111], 'L': [0b100, 0b100, 0b100, 0b100, 0b111],
  'Q': [0b111, 0b101, 0b101, 0b111, 0b011], 'U': [0b101, 0b101, 0b101, 0b101, 0b111],
  'X': [0b101, 0b101, 0b010, 0b101, 0b101], 'Z': [0b111, 0b001, 0b010, 0b100, 0b111],
  '.': [0, 0, 0, 0, 0b010], '-': [0, 0, 0b111, 0, 0], '/': [0b001, 0b001, 0b010, 0b100, 0b100],
  '+': [0, 0b010, 0b111, 0b010, 0], '!': [0b010, 0b010, 0b010, 0, 0b010],
}

// EVERY LETTER THE GAME CAN ACTUALLY SHOW, checked against the table rather than assumed. Any
// word the HUD draws has to be made of these, and this is the list to look at when one comes out
// with a hole in it.
export const missingGlyphs = text =>
  [...text.toUpperCase()].filter(c => !(c in GLYPH))

// THE FONT, LENT TO THE WORLD. The neon signs in props.js have been picking a word since step 5
// and drawing a blank bar, because there was nowhere to get letters from. Now that the alphabet
// is complete they can have it - and they take the HUD's exact glyphs rather than a second set,
// so a word on a shopfront and a word on the HUD are made of the same pixels. Two fonts in a game
// this size is one font too many.
export function drawTextTo(ctx, s, px, py, col, scale = 1) {
  ctx.fillStyle = col
  let cx = px
  for (const ch of s.toUpperCase()) {
    const g = GLYPH[ch]
    if (g) for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++)
      if (g[r] & (1 << (2 - b))) ctx.fillRect(cx + b * scale, py + r * scale, scale, scale)
    cx += 4 * scale
  }
  return cx - px - scale
}

export function makeHud() {
  const c = document.createElement('canvas')
  c.width = WIDTH; c.height = HEIGHT
  c.id = 'hud'
  document.body.appendChild(c)
  const x = c.getContext('2d')
  x.imageSmoothingEnabled = false
  return { c, x }
}

function text(x, s, px, py, col, scale = 1) {
  x.fillStyle = col
  let cx = px
  for (const ch of s.toUpperCase()) {
    const g = GLYPH[ch]
    if (g) for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++)
      if (g[r] & (1 << (2 - b))) x.fillRect(cx + b * scale, py + r * scale, scale, scale)
    cx += 4 * scale
  }
  return cx
}
export const textWidth = (s, scale = 1) => s.length * 4 * scale - scale

// A star, as a 7x7 bitmap. Drawn rather than stroked because a stroked star at seven pixels is a
// grey blob - at this size every pixel has to be placed by hand.
const STAR = [0b0001000, 0b0001000, 0b1111111, 0b0111110, 0b0011100, 0b0110110, 0b0100010]
// how many times a second a cooling star flicks off - fast enough to read as urgent, slow
// enough to count at a glance while you are driving
const BLINK_HZ = 6

// how much clear screen a spoken line keeps either side of itself
const SAY_PAD = 6

function star(x, px, py, lit) {
  x.fillStyle = lit ? '#f5c83c' : '#2a3042'
  for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++)
    if (STAR[r] & (1 << (6 - b))) x.fillRect(px + b, py + r, 1, 1)
}

export function drawHud(hud, g) {
  const { x } = hud
  x.clearRect(0, 0, WIDTH, HEIGHT)

  // ------------------------------------------------------------------- money, top right
  const money = '$' + g.money.toLocaleString('en-US')
  const w = textWidth(money, 2)
  x.fillStyle = 'rgba(12,18,32,.72)'
  x.fillRect(WIDTH - w - 12, 6, w + 8, 16)
  // HIS GREEN, measured off the video rather than guessed: the money in his top-right reads
  // #a6ed6b, a bright lime, where ours was a warm gold. Picking it out took some care - the
  // commonest green in that corner of his frame by a factor of sixteen is the GRASS behind the
  // HUD, at the very colour this game's grass was matched to earlier today.
  text(x, money, WIDTH - w - 8, 10, '#a6ed6b', 2)

  // the time, under the money - small, because it is reference rather than a readout you watch
  if (g.hour != null) {
    const hh = Math.floor(g.hour), mm = Math.floor((g.hour % 1) * 60)
    const clock = (hh < 10 ? '0' : '') + hh + ' ' + (mm < 10 ? '0' : '') + mm
    text(x, clock, WIDTH - textWidth(clock, 1) - 8, 26, '#9aa6bd', 1)
  }

  // ------------------------------------------------------------------- wanted stars, top centre
  // ALL OF THEM, always visible, dark when unlit - so you learn where they are before you ever
  // earn one, and the gap between 2 and 5 is legible at a glance rather than something to count.
  // The count comes from WANTED.max: it was typed as 5 here, and adding the video's sixth star
  // left the HUD unable to show it. A number the HUD and the rules both need belongs to the rules.
  //
  // AND THEY BLINK WHILE THEY COOL. His words: "if you stay out of their sight for long enough,
  // these stars begin blinking and eventually go away." The blinking is the tell that you are
  // getting away with it - without it, the stars simply vanish one day and you never learn that
  // breaking line of sight is the thing that works. Only the top star blinks: that is the one
  // about to go. At six nothing blinks, because at six nothing cools.
  const n = WANTED.max, sw = 9
  const cooling = (g.cool || 0) > 0 && g.wanted > 0 && g.wanted < WANTED.never
  const hide = cooling && Math.floor((g.t || 0) * BLINK_HZ) % 2 === 1
  for (let i = 0; i < n; i++) {
    const top = i === g.wanted - 1
    star(x, 213 - (n * sw) / 2 + i * sw, 7, i < g.wanted && !(top && hide))
  }
  // THE MISSION OBJECTIVE, pinned while one runs. The video keeps it on screen the whole time
  // ("Drop the sugar on the red X at the south beach (3 left)"), because a line that flashes once
  // and goes leaves you driving around trying to remember what you were told.
  if (g.missionHint) {
    const w = g.missionHint.length * 4
    x.fillStyle = '#0d1020cc'; x.fillRect(WIDTH / 2 - w / 2 - 3, HEIGHT - 32, w + 6, 11)
    text(x, g.missionHint, WIDTH / 2 - w / 2, HEIGHT - 29, '#ffe9a8')
  } else if (g.atGiver) {
    const p = g.giverPrompt || ''
    const w = p.length * 4
    x.fillStyle = '#0d1020cc'; x.fillRect(WIDTH / 2 - w / 2 - 3, HEIGHT - 32, w + 6, 11)
    text(x, p, WIDTH / 2 - w / 2, HEIGHT - 29, '#a6ed6b')
  }


  // THE WEAPON WHEEL, while it is held. Drawn in the middle because that is where the cursor
  // already is, and the wedge under the cursor is lit - picking by pointing, not by reading.
  if (g.wheel) {
    x.fillStyle = 'rgba(8,12,22,.62)'
    x.fillRect(0, 0, WIDTH, HEIGHT)
    const cx = WIDTH / 2, cy = HEIGHT / 2, R = 46
    for (let i = 0; i < WEAPONS.length; i++) {
      const at = wheelAt(i)
      const px = cx + at.x * R, py = cy + at.y * R
      const on = g.wheelPick === i
      const name = WEAPONS[i].name
      const w = textWidth(name, 1)
      x.fillStyle = on ? '#ffe9a8' : '#0d1020cc'
      x.fillRect(px - w / 2 - 4, py - 6, w + 8, 12)
      text(x, name, px - w / 2, py - 3, on ? '#13182a' : '#9aa6c0')
    }
    // and what is currently in hand, in the middle, so the wheel always says where you started
    const cur = weaponOf(g.weapon).name   // the module's own fallback, not a second guess
    text(x, cur, cx - textWidth(cur, 1) / 2, cy - 2, '#7af0a0')
  }

  // A HIT MARKER, for a fifth of a second where the shot landed. Without it a hit on somebody
  // off behind a building is a shot that vanished, and the player learns nothing from firing.
  // It is drawn at the CROSSHAIR, not at the body. That is where the player is looking, and the
  // body may be behind a building - a marker you have to find is not feedback.
  if (g.hitMark && g.t < g.hitMark.until && g.aimSx != null) {
    x.fillStyle = '#ff6a6a'
    for (const [ox, oy] of [[-3,-3],[2,-3],[-3,2],[2,2]]) x.fillRect(g.aimSx + ox, g.aimSy + oy, 2, 2)
  }

  // AND THE CROSSHAIR ITSELF, whenever you are on foot. Aiming is quantised to sixteen
  // directions, so the crosshair is the only thing that tells you which one you are on.
  if (g.onFoot && g.aimSx != null && !g.wheel) {
    x.fillStyle = '#e8eef8'
    x.fillRect(g.aimSx - 3, g.aimSy, 2, 1)
    x.fillRect(g.aimSx + 2, g.aimSy, 2, 1)
    x.fillRect(g.aimSx, g.aimSy - 3, 1, 2)
    x.fillRect(g.aimSx, g.aimSy + 2, 1, 2)
  }

  // ------------------------------------------------------------------- speed, bottom right
  //
  // LIFTED CLEAR OF THE BUTTONS ON A PHONE. The touch pads live in the bottom-right corner, which
  // is exactly where this was drawn - so on a phone your speed was behind the SLIDE button. The
  // HUD is one canvas over the whole screen and the pads are DOM on top of it, so nothing
  // overlaps in a way either side can detect; it only shows up by looking at a phone-shaped
  // window, which is the only reason I found it.
  const mph = Math.round(Math.abs(g.speed) * 2.23694)
  const sp = String(mph)
  const lift = g.touch ? 40 : 0
  text(x, sp, WIDTH - textWidth(sp, 3) - 26, 214 - lift, '#fffdf6', 3)
  text(x, 'MPH', WIDTH - textWidth('MPH', 1) - 6, 226 - lift, '#9aa6bd', 1)

  // the sprint clock, centred and big - the only number that ever needs to be read in a hurry
  if (g.clock != null) {
    const c = g.clock.toFixed(1)
    const w3 = textWidth(c, 3)
    x.fillStyle = g.clock < 4 ? '#ff4d6a' : '#f5d76e'
    text(x, c, Math.round(213 - w3 / 2), 26, g.clock < 4 ? '#ff4d6a' : '#f5d76e', 3)
  }

  // ------------------------------------------------------------------- what just happened
  // One line, centred, above the middle. It is the only place the game ever speaks, so it is
  // deliberately the only thing drawn at scale 2 outside the money - a game that shouts in four
  // places at once has nothing left to raise its voice with.
  if (g.say && g.sayLeft > 0) {
    // IT DROPS TO SCALE 1 WHEN IT DOES NOT FIT. Everything the game said used to be short -
    // CRUNCH, BUSTED, a payout - and scale 2 always fitted. Then the missions arrived with real
    // dialogue, and Brian's first line ran off BOTH edges of the screen: the player could not
    // read the sentence telling them what the mission was. Rather than trim the writing to the
    // font, the banner picks the biggest scale the line fits at. SAY_PAD keeps it off the edges.
    const scale = textWidth(g.say, 2) + SAY_PAD * 2 <= WIDTH ? 2 : 1
    const w2 = textWidth(g.say, scale)
    x.fillStyle = 'rgba(12,18,32,.74)'
    x.fillRect(213 - w2 / 2 - 5, 54, w2 + 10, scale === 2 ? 16 : 11)
    text(x, g.say, 213 - w2 / 2, 58, '#7af0a0', scale)
  }

  // ------------------------------------------------------- the standing order, top left
  // Small, and only ever one line. The order is a thing you keep in the back of your mind while
  // you drive, not a quest log: the moment it needs two lines it has stopped being something you
  // can read at 60 mph and started being something you stop to read.
  if (g.order) {
    text(x, g.order, 8, 8, g.orderHot ? '#56e0a0' : '#9aa6bd', 1)
  }

  // ------------------------------------------------------- the first-minute coach, under the say
  // Dimmer and smaller than an event banner on purpose: this is the game talking over your
  // shoulder, not telling you something just happened.
  if (g.coach) {
    const cw = textWidth(g.coach, 1)
    x.fillStyle = 'rgba(12,18,32,.7)'
    x.fillRect(213 - cw / 2 - 4, 76, cw + 8, 9)
    text(x, g.coach, Math.round(213 - cw / 2), 78, '#9fd8ff', 1)
  }

  // ------------------------------------------------------------------- minimap, bottom left
  // THE STREETS COME FROM THE SAME FUNCTION THE WORLD IS BUILT FROM, not from a drawn map: the
  // minimap asks world.js where the roads are, so it can never disagree with the town. A map that
  // is maintained separately from the thing it maps is a map that is wrong by the second week.
  // The minimap sits far enough off the bottom for its LABEL to fit under it. At the first
  // placement the circle cleared the edge by 8 px and the place name under it was drawn at y 236
  // of a 240-tall frame - two rows of a five-row font off the screen. A thing's label is part of
  // the thing when you are laying it out.
  // A BOX, NOT A DISC. His minimap is a bordered rectangle, a little wider than it is tall, and
  // ours was a circle. S is a single scale for both axes, so the map is never stretched - the box
  // being wider than it is tall simply shows more of the island left and right, which is what a
  // wide map is for.
  const HW = 36, HH = 27, S = HH, cx = HW + 8, cy = HEIGHT - HH - 19, span = 150
  x.fillStyle = 'rgba(10,16,28,.78)'
  x.fillRect(cx - HW, cy - HH, HW * 2, HH * 2)
  x.save(); x.beginPath(); x.rect(cx - HW + 1, cy - HH + 1, HW * 2 - 2, HH * 2 - 2); x.clip()
  // THE MINIMAP ASKS surfaceAt, LIKE EVERYTHING ELSE. It used to fill the whole disc green and
  // draw roads on top by reimplementing the road test inline - a third copy of logic that lives
  // in world.js, and a map on which the island had no edge. Drive towards a shore at night and
  // the minimap said land all the way to the rim.
  //
  // Now it draws what is actually there, which costs one surfaceAt per pixel of a 63-pixel disc
  // and means the map cannot disagree with the town.
  const MAP_COL = { water: '#1b3b57', sand: '#9c8f66', grass: '#2f5a52', road: '#6a7384' }
  for (let i = -HW; i <= HW; i++) for (let j = -HH; j <= HH; j++) {
    const wx = g.x + (i / S) * span, wz = g.z + (j / S) * span
    x.fillStyle = MAP_COL[surfaceAt(wx, wz)] || MAP_COL.grass
    x.fillRect(cx + i, cy + j, 1, 1)
  }
  // the next gate, as a pink dot on the minimap - so a sprint can be driven from the map when the
  // gate itself is behind a block
  if (g.gate) {
    const gi = Math.round((g.gate.x - g.x) / span * S), gj = Math.round((g.gate.z - g.z) / span * S)
    if (Math.abs(gi) < HW - 2 && Math.abs(gj) < HH - 2) { x.fillStyle = '#ff4d8d'; x.fillRect(cx + gi - 1, cy + gj - 1, 3, 3) }
  }

  // THE DROP, as a green dot - and CLAMPED TO THE RIM when it is off the map rather than hidden.
  // A marker you can only see once you are nearly there is no help at all: the whole question
  // during a delivery is "which way", and a dot pinned to the edge of the circle answers it from
  // anywhere on the island. It is drawn hollow at the rim and solid once it is really in range,
  // so the map never claims the drop is closer than it is.
  if (g.drop) {
    const di = (g.drop.x - g.x) / span * S, dj = (g.drop.z - g.z) / span * S
    const far = Math.hypot(di, dj)
    // clamped to the BOX now rather than a rim: the shrink that first puts the dot inside both
    // edges, so a drop due east pins to the side of the map and not to a circle that is not there
    const k = Math.min(1, (HW - 4) / Math.max(1e-6, Math.abs(di)), (HH - 4) / Math.max(1e-6, Math.abs(dj)))
    const px = Math.round(cx + di * k), py = Math.round(cy + dj * k)
    x.fillStyle = '#56e0a0'
    if (k < 1) { x.fillRect(px - 1, py - 1, 3, 3); x.fillStyle = '#0d1422'; x.fillRect(px, py, 1, 1) }
    else x.fillRect(px - 1, py - 1, 3, 3)
  }

  // AND THE MISSION, in amber, the same colour as Brian's post. It was being WORKED OUT every
  // frame and never drawn: you were told to ram the ice cream truck with nothing to say which
  // white van it was or which way it had gone, and told to collect the sugar at the trailer park
  // with nothing to say where the trailer park is. The delivery job has had a dot since it was
  // written; the missions were given the same field and nobody connected it to the map.
  if (g.missionMark) {
    const mi = (g.missionMark.x - g.x) / span * S, mj = (g.missionMark.z - g.z) / span * S
    const mk = Math.min(1, (HW - 4) / Math.max(1e-6, Math.abs(mi)), (HH - 4) / Math.max(1e-6, Math.abs(mj)))
    const mx = Math.round(cx + mi * mk), my = Math.round(cy + mj * mk)
    x.fillStyle = '#ffc94a'
    x.fillRect(mx - 2, my - 2, 5, 5)
    // hollow while it is off the edge of the map, solid once it is really there, so "that way"
    // and "here" do not look the same
    if (mk < 1) { x.fillStyle = '#0d1422'; x.fillRect(mx - 1, my - 1, 3, 3) }
  }

  // THE POLICE, as red dots. A chase in which you cannot tell whether they are behind you or
  // across the block is a chase you survive by luck. The minimap already knows where the streets
  // are; this is the one other thing worth putting on it, and only the one - a map that shows
  // every car shows nothing.
  if (g.cops) for (const c of g.cops) {
    const pi = Math.round((c.x - g.x) / span * S), pj = Math.round((c.z - g.z) / span * S)
    if (Math.abs(pi) > HW - 2 || Math.abs(pj) > HH - 2) continue
    // the ring flashes with the light bar, so a dot that is ON you reads differently from one
    // that is merely nearby
    x.fillStyle = (g.t * 6 | 0) % 2 ? '#ff3b4e' : '#5a86ff'
    x.fillRect(cx + pi - 1, cy + pj - 1, 3, 3)
  }

  // you, as an arrow pointing where the car points
  x.fillStyle = '#f5d76e'
  const a = g.heading
  for (let k = -3; k <= 3; k++) {
    const px = Math.round(cx + Math.sin(a) * k), py = Math.round(cy - Math.cos(a) * k)
    x.fillRect(px, py, 1, 1)
  }
  x.fillRect(Math.round(cx + Math.sin(a) * 3) - 1, Math.round(cy - Math.cos(a) * 3) - 1, 3, 3)
  x.restore()
  x.strokeStyle = '#0d1422'; x.lineWidth = 2
  x.strokeRect(cx - HW, cy - HH, HW * 2, HH * 2)
  // N, at the top edge, the way his map marks it. The map never rotates - it is north-up always -
  // so the letter is a statement about the map rather than a compass that has to be kept current.
  text(x, 'N', Math.round(cx - textWidth('N', 1) / 2), cy - HH + 2, '#8fa0b8', 1)

  // the place name, under the minimap, the way the reference labels its districts
  text(x, g.place, Math.round(cx - textWidth(g.place, 1) / 2), cy + HH + 4, '#cdd6e6', 1)
}

// ------------------------------------------------------------------------------ the whole island
//
// The minimap shows 150 metres. The island is now 1020 by 544 and a chop shop drop can be 1300
// metres away, so the minimap can tell you which way the drop is and never where it is - you
// drive at a dot on the rim and find out when you arrive. A map screen is what every game of this
// kind has for exactly this reason.
//
// IT IS DRAWN ON THE GAME'S OWN CANVAS, at 426x240, from the same road function the town is built
// from. It is not an HTML panel: a crisp vector map over a 2x2-block world is the same mismatch
// the whole HUD exists to avoid, and a map maintained apart from the thing it maps is a map that
// is wrong by the second week.
export function drawMap(hud, g) {
  const { x } = hud
  x.clearRect(0, 0, WIDTH, HEIGHT)
  x.fillStyle = 'rgba(8,12,22,.97)'
  x.fillRect(0, 0, WIDTH, HEIGHT)

  // the island, fitted into the frame with room for the title and the legend
  // THE LAND, NOT THE BLOCK GRID. The island is drawn overX past its last street east and west,
  // and overZ north and south, so a map of width x depth is a map of slightly less than the place
  // you can drive on - and a drop clamped to the real edge would sit outside the rectangle.
  const landW = TOWN.width + TOWN.overX * 2, landD = TOWN.depth + TOWN.overZ * 2
  const pad = 26
  const sc = Math.min((WIDTH - pad * 2) / landW, (HEIGHT - pad * 2 - 14) / landD)
  const w = landW * sc, h = landD * sc
  const ox = Math.round((WIDTH - w) / 2), oy = Math.round((HEIGHT - h) / 2) + 6
  // MARKERS ARE CLAMPED INTO THE ISLAND. Not everything in this game is on it - you can drive
  // into the sea, and the police spawn around where you were last seen, which near a shore puts
  // them over water. Drawn honestly they land outside the rectangle, on the black, where they
  // read as glitches rather than as cars. Clamped to the kerb they still answer the only question
  // the map is asked: which way.
  const toX = wx => Math.max(ox, Math.min(ox + w, Math.round(ox + (wx + landW / 2) * sc)))
  const toZ = wz => Math.max(oy, Math.min(oy + h, Math.round(oy + (wz + landD / 2) * sc)))

  x.fillStyle = '#12314a'                                   // the sea around it
  x.fillRect(ox - 10, oy - 8, w + 20, h + 16)
  x.fillStyle = '#2f5a52'                                   // land
  x.fillRect(ox, oy, w, h)

  // THE DISTRICTS, as bands in their own wall colour - the map says what kind of place each part
  // of town is, which is the thing a map is for and the thing the minimap cannot show at all.
  if (g.districts) {
    const span = w / g.districts.length
    for (let i = 0; i < g.districts.length; i++) {
      // each district's own map tint - see world.js for why it is not the wall or the roof
      x.fillStyle = g.districts[i].map || g.districts[i].roof[0]
      x.globalAlpha = .46
      x.fillRect(Math.round(ox + i * span), oy, Math.ceil(span), h)
      x.globalAlpha = 1
      // and a hard divider, because a soft edge between two pastels at this size is no edge
      if (i) { x.fillStyle = '#0d1422'; x.fillRect(Math.round(ox + i * span), oy, 1, h) }
    }
  }

  // THE STREETS, FROM THE SAME ARITHMETIC THAT LAYS THE SLABS - which is what the comment here
  // used to claim while drawing u * pitch, multiples of 68. The north-south roads are at -34, 34,
  // 102, so this map drew its vertical streets down the middle of every block, half a block from
  // the real ones, and had done since it was written. The town is laid at (c - cols / 2) * pitch;
  // so is this.
  x.fillStyle = '#6a7384'
  for (let c = 0; c <= TOWN.cols; c++) {
    const px = toX((c - TOWN.cols / 2) * TOWN.pitchX)
    if (px >= ox && px <= ox + w) x.fillRect(px, oy, 1, h)
  }
  for (let r = 0; r <= TOWN.rows; r++) {
    const pz = toZ((r - TOWN.rows / 2) * TOWN.pitchZ)
    if (pz >= oy && pz <= oy + h) x.fillRect(ox, pz, w, 1)
  }
  x.fillStyle = '#8c95a6'
  x.fillRect(ox, toZ(0) - 1, w, 3)                          // the highway, the one wide road

  // the drop, the next gate, then you - drawn last so nothing can cover you
  if (g.drop) {
    x.fillStyle = '#56e0a0'
    x.fillRect(toX(g.drop.x) - 2, toZ(g.drop.z) - 2, 5, 5)
    x.fillStyle = '#0d1422'
    x.fillRect(toX(g.drop.x) - 1, toZ(g.drop.z) - 1, 3, 3)
  }
  if (g.gate) {
    x.fillStyle = '#ff4d8d'
    x.fillRect(toX(g.gate.x) - 2, toZ(g.gate.z) - 2, 5, 5)
  }
  if (g.cops) for (const c of g.cops) {
    x.fillStyle = '#ff3b4e'
    x.fillRect(toX(c.x) - 1, toZ(c.z) - 1, 3, 3)
  }
  // you, with a dark halo so the arrow reads against a pastel district as well as against grass
  const px = toX(g.x), pz = toZ(g.z), a = g.heading || 0
  x.fillStyle = '#0d1422'
  x.fillRect(px - 3, pz - 3, 7, 7)
  x.fillStyle = '#f5d76e'
  for (let k = -3; k <= 3; k++)
    x.fillRect(Math.round(px + Math.sin(a) * k), Math.round(pz - Math.cos(a) * k), 1, 1)
  x.fillRect(px - 1, pz - 1, 3, 3)

  const title = 'THE KEYS'
  text(x, title, Math.round(213 - textWidth(title, 2) / 2), 6, '#f5d76e', 2)
  // the way back named for the device you are on - a phone has no TAB key to press
  const back = g.touch ? 'MENU  TO GO BACK' : 'TAB  BACK TO THE STREET'
  const legend = g.drop ? 'GREEN  THE DROP' : g.gate ? 'PINK  NEXT GATE' : back
  text(x, legend, Math.round(213 - textWidth(legend, 1) / 2), HEIGHT - 12, '#7f8ca3', 1)
}
