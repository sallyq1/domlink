#!/usr/bin/env node
import { runInit } from './init.js'
import { runFlash } from './flash.js'

function printHelp() {
  console.log(`
⚓ domlink — bridge between localhost and your IDE

Usage:
  domlink init                 Inject plugin + IDE settings into the current project
  domlink flash <file:line>    Scroll & highlight matching DOM in the open localhost tab
  domlink help                 Show this message

Options for flash:
  --port <n>                     Dev server port (default: auto-detect)
  --host <host>                  Dev server host (default: localhost)

Examples:
  npx @domlink/domlink init
  npx @domlink/domlink flash src/App.tsx:42
  npx @domlink/domlink flash src/App.tsx:42 --port 5173
`)
}

async function main() {
  const args = process.argv.slice(2)
  const cmd = args[0]

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printHelp()
    return
  }

  if (cmd === 'init') {
    await runInit(process.cwd())
    return
  }

  if (cmd === 'flash') {
    const loc = args[1]
    let port: number | undefined
    let host: string | undefined
    for (let i = 2; i < args.length; i++) {
      if (args[i] === '--port' && args[i + 1]) {
        port = Number(args[++i])
      } else if (args[i] === '--host' && args[i + 1]) {
        host = args[++i]
      } else if (args[i]?.startsWith('--port=')) {
        port = Number(args[i].slice('--port='.length))
      } else if (args[i]?.startsWith('--host=')) {
        host = args[i].slice('--host='.length)
      }
    }
    await runFlash(loc, { port, host, cwd: process.cwd() })
    return
  }

  console.error(`Unknown command: ${cmd}`)
  printHelp()
  process.exitCode = 1
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
