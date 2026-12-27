// THE CAMERA, AND THE FRAME IT DRAWS INTO.
//
// Two decisions here and the whole art direction rests on them.
//
// 1. LOW RESOLUTION, BLOWN UP. The renderer is told to draw WIDTH x HEIGHT (426x240) and style.css
//    scales that to the window with nearest-neighbour. Rendering full-size and then pixelating as
//    a post-process would look similar in a still and wrong in motion: edges would crawl, because
//    the geometry would still be moving on a fine grid underneath. Drawing small means a car
//    genuinely occupies 30 pixels and moves in whole ones.
//
// 2. ORTHOGRAPHIC, AT A FIXED 3/4 ANGLE. Measured off the reference frames rather than guessed:
//    in the diner shot you can see a building's FRONT and its ROOF at the same time, which fixes
//    the pitch around 50 degrees - a true top-down (GTA 1, 90 degrees) shows only roofs, and an
//    isometric 30 would show far more wall than that frame has. The yaw is there because the
//    beach-house in the 16:20 frame shows two faces, which no un-yawed camera can do.
//
//    Orthographic and not perspective: at this scale perspective would fan the far side of a
//    street outwards and the pixel grid would stop lining up with the ground.
//
// THE CAMERA NEVER ROTATES. One fixed angle for the whole game, like the reference. That is what
// lets every sprite be drawn once, from one side, and still look correct everywhere.

import { skyAt } from './sky.js'
const T = window.THREE

// Exported because a check reads them: the frame's size in metres is WIDTH / PPM, and the traffic
// spawn ring is sized against it. They were made private in an export audit that asked only
// whether another MODULE imported them - the checks are a consumer too, which is the rule that
// audit wrote down and that this is the first case of.
export const WIDTH = 426, HEIGHT = 240   // 16:9, and 426 is wide enough to read a street
// Exported because a check reads them: these two angles ARE the art direction, and the comment at
// the top of this file says so at length while nothing held them to it. A camera at 20 degrees is
// a different game.
// AIMING AT SOMETHING THAT IS NOT ON THE GROUND. The camera looks at a point on the ground, so
// anything with height appears further up the screen than the point it stands on - a lamp post
// leans away from you, which is right. A PLANE at cruise height is a whole screen away from the
// ground beneath it, and following its x and z put it off the top edge entirely: you flew by
// watching the island slide past, with no aircraft anywhere in shot.
//
// The ground point that puts a thing of height y in the middle is y / tan(PITCH) further along
// the camera's own heading. On the ground this is zero and nothing changes.
export const groundAimFor = (x, z, y, pitch = PITCH, yaw = YAW) => {
  // MINUS, toward the camera. Plus put the plane twice as far off the top of the screen as
  // leaving it alone did - the correction and the error added up instead of cancelling, which is
  // the clearest possible sign you have the direction backwards and the cleanest way to find out:
  // measure where the thing actually projects rather than reasoning about the sign.
  const k = (y || 0) / Math.tan(pitch)
  return { x: x - Math.sin(yaw) * k, z: z - Math.cos(yaw) * k }
}

export const PITCH = 52 * Math.PI / 180  // degrees above the horizon
export const YAW   = 32 * Math.PI / 180  // and round from due north
// PIXELS PER METRE - the scale of the whole game, and the number that decides how much town you
// can see at once. Set to 8 first, which put a 4.2 m car at 34 pixels and looked right in
// isolation - and then the town went in and the frame held four buildings. Measured off the
// reference instead: in its beach shot a car is about a twentieth of the frame width, so on a
// 426-wide frame that is roughly 21 pixels for 4.2 m. Five. The frame is 85 m across at that,
// which is a street and its far side rather than a doorway.
export const PPM   = 5

export function makeView(canvas) {
  const gl = new T.WebGLRenderer({ canvas, antialias: false, alpha: false })
  // ANTIALIAS OFF, PIXEL RATIO 1. Both would be fighting the point: a smoothed edge on a 426-wide
  // frame is a grey pixel where the art wants a hard one, and a retina ratio would quietly draw
  // the frame at 2x and undo the resolution choice above.
  gl.setPixelRatio(1)
  gl.setSize(WIDTH, HEIGHT, false)
  gl.setClearColor(0x1a9aa8)

  const scene = new T.Scene()

  // The frustum is sized in METRES from the frame size and PPM, so "8 pixels per metre" is true
  // on screen rather than approximately true: 426/8 = 53.25 m across, 30 m deep.
  const halfW = WIDTH / PPM / 2, halfH = HEIGHT / PPM / 2
  const cam = new T.OrthographicCamera(-halfW, halfW, halfH, -halfH, -200, 400)

  // Lighting that keeps the pixels flat. A single soft directional plus a strong ambient: enough
  // to tell a wall from a roof, not enough to shade a face into a gradient, which would break the
  // limited-palette look the sprites are drawn with.
  // THE FIRST FRAME'S LIGHT COMES FROM THE DAY TABLE, not from literals here. These were
  // written as 0xfff1cf and 0xbfd4ff - and that blue ambient is the one sky.js STOPPED using
  // when the island was matched to the reference, so this file was still carrying the colour the
  // game had abandoned. It never showed, because apply() overwrites both on the first frame, but
  // a constant that has quietly drifted from its twin is a bug that has not gone off yet.
  const noon = skyAt(12)
  const sun = new T.DirectionalLight(noon.sunCol, noon.sunPow)
  sun.position.set(-.5, 1, .35)
  scene.add(sun, new T.AmbientLight(noon.ambCol, noon.ambPow))

  return { gl, scene, cam, aim: aimAt.bind(null, cam) }
}

// Point the camera at a place on the ground, from the fixed angle.
//
// THE SNAP IS NOT A DETAIL. Without it the camera slides between pixels and the entire world
// shimmers as you drive - every edge in the frame crawls by a pixel and back. Rounding the eye to
// whole screen pixels costs a camera that lags its target by up to half a pixel, and buys a
// picture that is genuinely still. This is the thing that separates pixel art in 3D from a 3D
// game with a pixelated filter on it.
export function aimAt(cam, x, z, snap = true) {
  const d = 120                                   // far enough back that nothing clips the near plane
  let ex = x + Math.sin(YAW) * Math.cos(PITCH) * d
  let ez = z + Math.cos(YAW) * Math.cos(PITCH) * d
  const ey = Math.sin(PITCH) * d

  if (snap) {
    // round the TARGET along the camera's own screen axes, not along world x/z, or the snap is
    // itself at an angle to the pixel grid and does nothing
    const rx = Math.cos(YAW), rz = -Math.sin(YAW)          // screen-right, on the ground
    const u = (x * rx + z * rz)
    const v = (x * -rz + z * rx)
    const su = Math.round(u * PPM) / PPM
    const sv = Math.round(v * PPM) / PPM
    const sx = su * rx + sv * -rz
    const sz = su * rz + sv * rx
    ex += sx - x; ez += sz - z
    x = sx; z = sz
  }
  cam.position.set(ex, ey, ez)
  cam.lookAt(x, 0, z)
  cam.updateProjectionMatrix()
  return [x, z]
}

// Fit the upscaled canvas into the window without ever stretching a pixel out of square.
// style.css does the work with object-fit; this only keeps the backing store honest if the
// window changes shape.
export function resize(view) {
  view.gl.setSize(WIDTH, HEIGHT, false)
}
