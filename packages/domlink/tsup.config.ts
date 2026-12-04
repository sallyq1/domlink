import { defineConfig } from 'tsup'

export default defineConfig([
  {
    entry: {
      index: 'src/index.ts',
      vite: 'src/vite.ts',
      webpack: 'src/webpack.ts',
      nuxt: 'src/nuxt.ts',
      cli: 'src/cli/index.ts',
    },
    format: ['esm', 'cjs'],
    dts: true,
    splitting: false,
    sourcemap: true,
    clean: true,
    external: ['vite', 'webpack', 'launch-editor', 'ws'],
    platform: 'node',
    target: 'node18',
    // Prefer ESM semantics for import.meta in middleware path resolution
    shims: true,
  },
  {
    entry: {
      client: 'src/client/overlay.ts',
    },
    format: ['iife'],
    outExtension() {
      return { js: '.iife.js' }
    },
    dts: false,
    splitting: false,
    sourcemap: true,
    platform: 'browser',
    target: 'es2020',
    minify: false,
    // Source is already an IIFE; emit a plain browser bundle name
    globalName: 'domlinkClient',
  },
])
