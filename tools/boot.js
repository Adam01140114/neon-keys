// THE MEASURING HARNESS, paste-once, use-everywhere.
//
// tools/look.js turns ONE frame into numbers. This brings the game up, loads that ruler, and
// defines the fourteen places the numbers are always taken from - a highway shot and a street
// shot in each of the seven districts - so a before and an after are the same fourteen frames
// and not fourteen frames each.
//
// WHY THIS IS A FILE RATHER THAN SOMETHING TYPED EACH TIME. Twice now a session has measured
// through `gl.render(scene, cam)`, which is NOT how the game draws: that skips the outline pass
// entirely, so every number came off a picture no player ever sees. __pix below goes through the
// two-pass path, and it is here so nobody has to remember it again.
//
//   eval(await fetch('/tools/boot.js').then(r => r.text()))   // in the game page's console
//   await window.__sweep14()                                   // the fourteen-spot average
//
// It MOVES THE PLAYER (nk.put) and SETS THE CLOCK (nk.setHour). Back the save up before using it
// on a machine whose save matters, and put it back afterwards - the page writes its in-memory
// state back on unload, so restoring localStorage alone is not enough.

// Bring the game up, load the ruler, and define the 14 sample spots. Re-run after every reload.
if (!window.__nk) { const b = document.getElementById('play'); if (b) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })) }
for (let i = 0; i < 90 && !window.__nk; i++) await new Promise(r => setTimeout(r, 100))
eval(await fetch('/tools/look.js').then(r => r.text()))
window.__clip = (d, N) => { let h = 0, a = 0; for (let i = 0; i < N; i++) { const r=d[i*4],g=d[i*4+1],b=d[i*4+2]
  if (r===255||g===255||b===255) h++; if (r>=250||g>=250||b>=250) a++ } return { pinned255:+(h/N).toFixed(3), near:+(a/N).toFixed(3) } }
window.__dark = (d, N, th) => { let n = 0; for (let i = 0; i < N; i++) if (Math.max(d[i*4],d[i*4+1],d[i*4+2])/255 < th) n++; return +(n/N).toFixed(3) }
window.__bins = (d, N) => { const m = new Map()
  for (let i = 0; i < N; i++) { const r=d[i*4],g=d[i*4+1],b=d[i*4+2]; const k=((r>>4)<<8)|((g>>4)<<4)|(b>>4)
    let e = m.get(k); if (!e) { e = [0,0,0,0]; m.set(k, e) } e[0]+=r; e[1]+=g; e[2]+=b; e[3]++ }
  return [...m.values()].sort((a,b)=>b[3]-a[3]).slice(0,10)
    .map(e => '#' + [0,1,2].map(i=>Math.round(e[i]/e[3]).toString(16).padStart(2,'0')).join('') + ' ' + (e[3]/N*100).toFixed(1) + '%') }
const nk = window.__nk, mod = await import('/src/world.js'), TW = mod.TOWN
window.__spots = (() => { const span = TW.width / 7, out = []
  for (let d = 0; d < 7; d++) { const cx = (d + .5) * span - TW.width / 2
    out.push({ name: mod.districtAt(cx).name + '-highway', x: mod.nearRoadX(cx) + 2.2, z: 2.2, a: 0 })
    out.push({ name: mod.districtAt(cx).name + '-street', x: mod.nearRoadX(cx) + 2.2, z: mod.nearRoadZ(TW.pitchZ * 1.2) + 2.2, a: Math.PI / 2 }) }
  return out })()
window.__pix = async function (spot) {
  nk.setHour(13); nk.put(spot.x, spot.z, spot.a)
  for (let i = 0; i < 26; i++) await new Promise(r => requestAnimationFrame(r))
  const gl = nk.view.gl, ol = nk.outline && nk.outline()
  if (ol) { gl.setRenderTarget(ol.target); gl.render(nk.scene, nk.cam)
            gl.setRenderTarget(null); gl.render(ol.scene, ol.cam) }
  else gl.render(nk.scene, nk.cam)
  const s = nk.view.gl.domElement
  const c = document.createElement('canvas'); c.width = s.width; c.height = s.height
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(s, 0, 0)
  return { c, d: x.getImageData(0, 0, c.width, c.height).data, N: c.width * c.height }
}
window.__tiles = (d, w, h) => {
  const q = new Int32Array(w * h)
  for (let i = 0; i < w * h; i++) q[i] = ((d[i*4]>>4)<<8) | ((d[i*4+1]>>4)<<4) | (d[i*4+2]>>4)
  let n = 0, lo = 0, hi = 0, sum = 0
  for (let ty = 0; ty + 8 <= h; ty += 8) for (let tx = 0; tx + 8 <= w; tx += 8) {
    const seen = new Set()
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) seen.add(q[(ty+y)*w + tx+x])
    n++; sum += seen.size; if (seen.size <= 3) lo++; if (seen.size >= 8) hi++
  }
  return { tileLo: +(lo/n).toFixed(3), tileHi: +(hi/n).toFixed(3) }
}
window.__shoot = async function (spot, save) {
  const { c, d, N } = await window.__pix(spot)
  if (save) await fetch('http://127.0.0.1:5601/' + save + '.png', { method: 'POST', body: c.toDataURL('image/png') }).catch(() => {})
  return { name: spot.name, ...window.__look(d, c.width, c.height), ...window.__clip(d, N), ...window.__tiles(d, c.width, c.height), darkBelow34: window.__dark(d, N, .34) }
}
window.__sweep14 = async function (tag) {
  const out = []
  for (const s of window.__spots) { const m = await window.__shoot(s, tag ? tag + '-' + s.name.replace(/[^\w]/g,'_') : null)
    delete m.top; delete m.hue12; out.push(m) }
  const avg = k => +(out.reduce((a,m)=>a+m[k],0)/out.length).toFixed(3)
  return { colours: Math.round(avg('colours')), used99: Math.round(avg('used99')), sat: avg('sat'), val: avg('val'),
    vivid: avg('vivid'), edge: avg('edge'), flat: avg('flat'), tileCol: avg('tileCol'), tileLo: avg('tileLo'), tileHi: avg('tileHi'),
    pinned255: avg('pinned255'), darkBelow34: avg('darkBelow34') }
}
'booted'
