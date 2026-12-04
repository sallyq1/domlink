import http from 'node:http'

const port = 5173

function openSse() {
  return new Promise((resolve, reject) => {
    const req = http.get(`http://127.0.0.1:${port}/__domlink/events`, (res) => {
      let gotFlash = false
      res.setEncoding('utf8')
      res.on('data', (chunk) => {
        if (chunk.includes('"type":"flash"') || chunk.includes('"type": "flash"')) {
          gotFlash = true
          resolve({ gotFlash: true })
          req.destroy()
        }
      })
      setTimeout(() => {
        if (!gotFlash) {
          resolve({ gotFlash: false })
          req.destroy()
        }
      }, 3000)
    })
    req.on('error', reject)
  })
}

const ssePromise = openSse()
await new Promise((r) => setTimeout(r, 300))

const health = await fetch(`http://127.0.0.1:${port}/__domlink/health`).then((r) => r.json())
console.log('health', health)

const flash = await fetch(
  `http://127.0.0.1:${port}/__domlink/flash?loc=${encodeURIComponent('playground/src/App.tsx:22')}`,
).then((r) => r.json())
console.log('flash', flash)

const result = await ssePromise
console.log('sse received flash', result)
