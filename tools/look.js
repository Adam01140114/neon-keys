// ONE RULER, USED ON BOTH PICTURES.
//
// Robert said ours still does not look as good as his. "Looks worse" is not something you can fix,
// so this turns a frame into numbers: how colourful it is, how many colours it uses, how much of it
// is flat fill, how much is edge, and what colour its shadows are. The same text is pasted into his
// video's tab and into ours, so a difference in the numbers is a difference in the pictures and not
// a difference in the measuring.
//
// His frame is 1080p H.264. Box-averaging it 4:1 down to our 480x270 undoes the upscale, and
// quantising to 4 bits a channel absorbs what is left of the compression noise - without that step
// his colour count reads in the thousands and means nothing.
window.__look = function (data, w, h) {
  const Q = v => (v >> 4) & 15                       // 4 bits a channel: 4096 possible colours
  const key = (r, g, b) => (Q(r) << 8) | (Q(g) << 4) | Q(b)
  const N = w * h
  const q = new Uint16Array(N), lum = new Float32Array(N)
  const bins = new Map()
  let sat = 0, val = 0, vivid = 0, dark = 0, dsx = 0, dsy = 0, dsat = 0
  const hue12 = new Array(12).fill(0)
  for (let i = 0; i < N; i++) {
    const r = data[i * 4] / 255, g = data[i * 4 + 1] / 255, b = data[i * 4 + 2] / 255
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn
    const s = mx === 0 ? 0 : d / mx
    sat += s; val += mx
    if (s > .45 && mx > .35) vivid++
    let hd = 0
    if (d > 1e-6) {
      hd = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
      hd *= 60; if (hd < 0) hd += 360
      hue12[Math.min(11, Math.floor(hd / 30))] += s          // weighted by how colourful it is
    }
    if (mx < .42 && mx > .02) {                              // the shadow end of the picture
      dark++; dsat += s
      const a = hd * Math.PI / 180; dsx += Math.cos(a) * s; dsy += Math.sin(a) * s
    }
    q[i] = key(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])
    lum[i] = .299 * r + .587 * g + .114 * b
    bins.set(q[i], (bins.get(q[i]) || 0) + 1)
  }
  let edge = 0, pairs = 0, flat = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (x + 1 < w) { pairs++; if (Math.abs(lum[i] - lum[i + 1]) >= .063) edge++ }
    if (y + 1 < h) { pairs++; if (Math.abs(lum[i] - lum[i + w]) >= .063) edge++ }
    if (x > 0 && y > 0 && x + 1 < w && y + 1 < h &&
        q[i] === q[i - 1] && q[i] === q[i + 1] && q[i] === q[i - w] && q[i] === q[i + w]) flat++
  }
  let tiles = 0, tileCol = 0
  for (let ty = 0; ty + 8 <= h; ty += 8) for (let tx = 0; tx + 8 <= w; tx += 8) {
    const seen = new Set()
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) seen.add(q[(ty + y) * w + tx + x])
    tiles++; tileCol += seen.size
  }
  const top = [...bins.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24)
    .map(([k, n]) => [((k >> 8) & 15) * 17, ((k >> 4) & 15) * 17, (k & 15) * 17, +(n / N).toFixed(4)])
  const hsum = hue12.reduce((a, b) => a + b, 0) || 1
  const r2 = v => +v.toFixed(3)
  return {
    sat: r2(sat / N), val: r2(val / N), vivid: r2(vivid / N),
    colours: bins.size, used99: (() => { let a = 0, n = 0
      for (const [, c] of [...bins.entries()].sort((x, y) => y[1] - x[1])) { a += c; n++; if (a > N * .99) break }
      return n })(),
    edge: r2(edge / pairs), flat: r2(flat / N), tileCol: r2(tileCol / tiles),
    hue12: hue12.map(v => r2(v / hsum)),
    shadow: { share: r2(dark / N), sat: r2(dark ? dsat / dark : 0),
      hue: dark ? Math.round((Math.atan2(dsy, dsx) * 180 / Math.PI + 360) % 360) : -1 },
    top,
  }
}
'look ready'
