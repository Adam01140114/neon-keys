// THE DAY, AND THE NIGHT.
//
// The reference has a cycle and this is why it matters beyond atmosphere: a town called Neon Keys
// has no neon until it gets dark. Every sign in props.js has been lit since step 5 and nobody
// could tell, because at noon a lit box on a sunlit wall is just a box. The cycle is what turns
// all of that on.
//
// FOUR THINGS MOVE and nothing else needs to:
//   the sun's colour and strength        - warm and low, then nothing
//   the ambient fill                     - warm by day, then a deep blue that keeps shapes legible
//     (it was daylight blue, which is what the sky actually is, and it was wrong: measured against
//      the reference the ambient outweighs the sun .85 to .58, so a blue fill flipped every warm
//      cream wall to blue-grey. The reference's ground reads +1 to +47 red-minus-blue; ours read
//      -21 to -35. Day is warm here now; night keeps its blue, because night IS blue.)
//   the clear colour behind the world    - which IS the sea, so the water changes with the sky
//   the cast shadows                     - they fade out, because a shadow needs a sun
//
// WHAT DELIBERATELY DOES NOT MOVE: the neon, the street lamps and the lit shop windows. They are
// MeshBasicMaterial, so no light touches them and they hold their exact colour at every hour. That
// is the entire trick - they do not "come on" at dusk, everything around them goes down, and they
// are simply what is left. It costs nothing and it is what real neon does.

const T = window.THREE

// A key frame per part of the day. Hours are game hours; the cycle interpolates between them.
//
// THE DAY SUN CAME DOWN BY A QUARTER, because the old one was off the top of the range. A lit
// wall got ambient .85 plus sun .58 through the ramp's lit band - a gain of 1.295 on red - and
// a wall is #cbc6bd, so red came out at 263 and the screen gave back 255. Twelve to seventeen
// per cent of every frame had a channel pinned, 6-13% of it at exactly 255, and all of it was
// wall and pavement. A clipped pixel carries no colour and no shading, so the brightest sixth
// of the picture was flat white-cream with the detail cut off it - which is most of why this
// looked washed out beside the reference while the shapes underneath were right.
//
// .45 was not picked for taste. It is where three surfaces land on his at once, measured off
// his frames at 480x270: a lit wall #eeddbd against his #eeddbb, the same wall shaded #b6a992
// against his #bbaa99, grass #6f9a45 against his #779944. The lit-to-shaded ratio comes out
// .76 where his is .785, so the form on a wall is his as well, not just the colour.
const KEYS = [
  { h: 0,  sun: [0x16203c, .05], amb: [0x3f58a0, .74], sea: 0x1e172b, shade: .1 },
  { h: 5,  sun: [0x2a3356, .10], amb: [0x4760a4, .76], sea: 0x252b43, shade: .16 },
  { h: 7,  sun: [0xffbb7a, .35], amb: [0xcbbfae, .70], sea: 0x2b7083, shade: .44 },
  { h: 12, sun: [0xfff1cf, .45], amb: [0xe0d6c4, .85], sea: 0x289099, shade: .52 },
  { h: 17, sun: [0xffd49a, .40], amb: [0xdccdb6, .78], sea: 0x2b8995, shade: .6 },
  { h: 19, sun: [0xff9a5c, .26], amb: [0xa89aa0, .60], sea: 0x3b6579, shade: .4 },
  { h: 20.5, sun: [0x6a4b7a, .14], amb: [0x5468b4, .76], sea: 0x293e52, shade: .18 },
  { h: 22, sun: [0x1c2648, .06], amb: [0x435ca2, .74], sea: 0x201d33, shade: .1 },
  { h: 24, sun: [0x16203c, .05], amb: [0x3f58a0, .74], sea: 0x1e172b, shade: .1 },
]

// DUSK IS A FRACTION OF THE SUN, NOT A NUMBER. Both thresholds below used to be absolute sun
// powers - .30 for "the world is dark", .45 for "the lamps come on" - which is a number owned by
// the table above typed out somewhere else. Lowering the day sun to stop the walls clipping moved
// noon under the old .30 and turned the street lamps on at nine in the morning, and the check
// that caught it had to be read twice before it was obvious why. They are fractions of the
// table's own brightest hour now, so the table can move and dusk stays where it is.
const PEAK = Math.max(...KEYS.map(k => k.sun[1]))

const lerp = (a, b, t) => a + (b - a) * t
function mixHex(a, b, t) {
  const ar = a >> 16 & 255, ag = a >> 8 & 255, ab = a & 255
  const br = b >> 16 & 255, bg = b >> 8 & 255, bb = b & 255
  return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t))
}

export function skyAt(hour) {
  const h = ((hour % 24) + 24) % 24
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++
  const a = KEYS[i], b = KEYS[i + 1]
  const t = (h - a.h) / (b.h - a.h)
  return {
    sunCol: mixHex(a.sun[0], b.sun[0], t), sunPow: lerp(a.sun[1], b.sun[1], t),
    ambCol: mixHex(a.amb[0], b.amb[0], t), ambPow: lerp(a.amb[1], b.amb[1], t),
    sea: mixHex(a.sea, b.sea, t),
    shade: lerp(a.shade, b.shade, t),
    // HOW DARK IS IT, as one number other systems can ask. Headlights, the light bar's reach and
    // the lit windows all want the same answer, and three systems each deciding for themselves
    // when night starts is three systems that disagree at dusk.
    night: Math.max(0, Math.min(1, (PEAK * .517 - lerp(a.sun[1], b.sun[1], t)) / (PEAK * .448))),
    // AND WHEN THE LIGHTS GO ON, which is a different question and needs its own number. `night`
    // is about how dark the WORLD is and is still 0 at seven in the evening; a street lamp and a
    // pair of headlights come on well before that, because the sun has been dropping for hours.
    //
    // This started life as a constant inside props.js and lasted one commit before it became the
    // second definition of dusk in the codebase - which is precisely what the paragraph above
    // warns about. Both now live here, next to each other, where the disagreement is visible.
    lit: Math.max(0, Math.min(1, (PEAK * .776 - lerp(a.sun[1], b.sun[1], t)) / (PEAK * .517))),
  }
}

// THE CLOCK. A full day in DAY_SECONDS of real time, and the video gives the number: "the game
// has a clock going at all times and a full day lasts about 20 minutes".
//
// This was 480 - eight minutes - chosen so that a player who sits still sees a sunset. That is a
// defensible reason and it is not his, and the brief was to match the video. Twenty minutes also
// costs less than it sounds: a drive from one end of the island to the other now happens at ONE
// time of day rather than crossing a sunset halfway, which is how the reference frames look.
export const DAY_SECONDS = 1200
export const startHour = 16.5          // late afternoon, where the reference's frames sit

export function makeSky(view, shadowMat) {
  const { scene, gl } = view
  const sun = scene.children.find(o => o.isDirectionalLight)
  const amb = scene.children.find(o => o.isAmbientLight)
  return function apply(hour) {
    const s = skyAt(hour)
    sun.color.setHex(s.sunCol); sun.intensity = s.sunPow
    amb.color.setHex(s.ambCol); amb.intensity = s.ambPow
    gl.setClearColor(s.sea)
    // the shared shadow material - one object, so every cast shadow in the world fades together
    if (shadowMat) shadowMat.opacity = s.shade
    return s
  }
}

// HEADLIGHTS. A flat cone of light on the road in front of a car, drawn only when it is dark
// enough to matter. Not a real light: twenty spotlights would cost more than the rest of the game
// put together, and at this resolution a lit patch of road is indistinguishable from one.
// The beam's SHAPE is a texture, not geometry: a trapezoid that fades out along its length and
// off both sides. As a plain rectangle it reads as a tan mat laid on the road - the thing you
// notice is the straight edge, and a light does not have one. Drawn at 16x32 so its own fade is
// made of the same coarse steps as everything else rather than a smooth 8-bit ramp.
function beamTex() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 32
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false
  for (let row = 0; row < 32; row++) {
    const t = row / 31                       // 0 at the car, 1 at the far end
    const halfW = 2.2 + t * 5.4              // the spread
    const fade = (1 - t) * (1 - t)           // bright near, gone far
    for (let col = 0; col < 16; col++) {
      const d = Math.abs(col + .5 - 8) / halfW
      if (d > 1) continue
      const a = fade * (1 - d * d)
      if (a < .02) continue
      x.fillStyle = 'rgba(255,233,168,' + a.toFixed(3) + ')'
      x.fillRect(col, row, 1, 1)
    }
  }
  const t = new T.Texture(c)
  t.magFilter = t.minFilter = T.NearestFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
}
let BEAM_TEX = null

export function makeBeam() {
  if (!BEAM_TEX) BEAM_TEX = beamTex()
  const g = new T.Mesh(
    new T.PlaneGeometry(7.6, 12),
    new T.MeshBasicMaterial({ map: BEAM_TEX, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })
  )
  g.rotation.x = -Math.PI / 2
  g.position.set(0, .06, 7.0)         // ahead of the car, and CLEAR OF THE ROAD: at y=0 it sits
  // exactly on the carriageway and z-fights with it, which draws as a torn wedge rather than a
  // pool of light - the shape in the first night screenshot that looked like a bug in the mesh.
  g.renderOrder = 2
  return g
}
