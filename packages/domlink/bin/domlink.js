#!/usr/bin/env node
import('../dist/cli.js').catch((err) => {
  console.error('Failed to load domlink CLI. Did you run npm run build?', err)
  process.exit(1)
})
