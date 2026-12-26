// A DEV SERVER THAT CANNOT SERVE YOU A STALE FILE.
//
// This exists because of a wasted round. The HUD canvas was coming out unstyled - position static,
// object-fit fill - and the obvious reading was a CSS bug. The file on disk was correct the whole
// time; `fetch('/style.css')` returned the right bytes. The BROWSER had the old stylesheet cached
// and was handing it to the page, so every screenshot and every computed-style probe was an
// honest measurement OF THE WRONG BUILD.
//
// That is the worst shape a verification can take: it does not error, it does not look stale, it
// just quietly answers a question about something you are not working on. A no-store header costs
// nothing in development and removes the whole class.
import { createServer } from 'http'
import { readFile } from 'fs/promises'
import { extname, join, normalize } from 'path'

const ROOT = new URL('..', import.meta.url).pathname
const PORT = Number(process.argv[2] || 5599)
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' }

createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0])
  const file = join(ROOT, normalize(path === '/' ? '/index.html' : path).replace(/^(\.\.[/\\])+/, ''))
  try {
    const body = await readFile(file)
    res.writeHead(200, {
      'Content-Type': TYPE[extname(file)] || 'application/octet-stream',
      // the point of the whole file
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache',
    })
    res.end(body)
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not here')
  }
}).listen(PORT, '127.0.0.1', () => console.log('neon keys on http://127.0.0.1:' + PORT))
