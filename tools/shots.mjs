// A SIDECAR THAT TAKES PICTURES OFF A PAGE AND PUTS THEM ON DISK.
//
// Screenshots that come back as images can be looked at but not measured, and a 480x270 PNG is too
// big to hand back through a javascript result. This takes a POSTed data URL and writes the file,
// so a frame of his video and a frame of ours can be compared by the numbers and not by eye.
// Development only: it writes nothing outside the folder it is given.
import { createServer } from 'http'
import { writeFile, readdir } from 'fs/promises'
import { join, basename } from 'path'

const DIR = process.argv[3] || '/private/tmp/claude-501/s/362544694666/scratchpad/nk-shots'
const PORT = Number(process.argv[2] || 5601)

createServer(async (req, res) => {
  const head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Allow-Methods': 'POST, OPTIONS, GET' }
  if (req.method === 'OPTIONS') { res.writeHead(204, head); return res.end() }
  if (req.method === 'GET') {
    const names = await readdir(DIR).catch(() => [])
    res.writeHead(200, { ...head, 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ dir: DIR, files: names }))
  }
  const name = basename(decodeURIComponent(req.url.slice(1)) || 'shot') .replace(/[^\w.-]/g, '_')
  let body = ''
  for await (const part of req) body += part
  const comma = body.indexOf(',')
  const bytes = Buffer.from(comma < 0 ? body : body.slice(comma + 1), 'base64')
  await writeFile(join(DIR, name.endsWith('.png') ? name : name + '.png'), bytes)
  res.writeHead(200, { ...head, 'Content-Type': 'text/plain' })
  res.end(String(bytes.length))
}).listen(PORT, '127.0.0.1', () => console.log('shots -> ' + DIR + ' on ' + PORT))
