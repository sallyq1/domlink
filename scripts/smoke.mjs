async function main() {
  const h = await fetch('http://localhost:5173/__domlink/health').then((r) => r.json())
  console.log('health', h)

  const html = await fetch('http://localhost:5173/').then((r) => r.text())
  console.log('html has client', html.includes('/__domlink/client.js'))

  const js = await fetch('http://localhost:5173/__domlink/client.js').then((r) => r.text())
  console.log('client bytes', js.length, 'has flash', js.includes('__domlink-flash'))

  const app = await fetch('http://localhost:5173/src/App.tsx').then((r) => r.text())
  const tags = [...app.matchAll(/data-domlink["']?\s*[:=]\s*["']([^"']+)["']/g)].map((m) => m[1])
  console.log('App tags', tags)

  const items = await fetch('http://localhost:5173/src/ItemList.tsx').then((r) => r.text())
  const itemTags = [...items.matchAll(/data-domlink["']?\s*[:=]\s*["']([^"']+)["']/g)].map((m) => m[1])
  console.log('ItemList tags', itemTags)

  const flash = await fetch(
    'http://localhost:5173/__domlink/flash?loc=' + encodeURIComponent('src/App.tsx:8'),
  ).then((r) => r.json())
  console.log('flash', flash)

  // CLI path
  const { spawnSync } = await import('node:child_process')
  const cli = spawnSync(
    process.execPath,
    ['packages/domlink/bin/domlink.js', 'flash', 'src/App.tsx:8', '--port', '5173'],
    { encoding: 'utf8', cwd: process.cwd() },
  )
  console.log('cli stdout', cli.stdout.trim())
  console.log('cli stderr', cli.stderr.trim())
  console.log('cli code', cli.status)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
