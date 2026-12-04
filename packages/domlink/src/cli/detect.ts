import fs from 'node:fs'
import path from 'node:path'

export type Framework =
  | 'vite'
  | 'next'
  | 'nuxt'
  | 'webpack'
  | 'html'
  | 'unknown'

export interface DetectResult {
  framework: Framework
  packageJson: Record<string, unknown> | null
  configFile: string | null
  hasReact: boolean
  hasVue: boolean
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}

function firstExisting(root: string, names: string[]): string | null {
  for (const name of names) {
    const p = path.join(root, name)
    if (fs.existsSync(p)) return name
  }
  return null
}

export function detectProject(root = process.cwd()): DetectResult {
  const pkgPath = path.join(root, 'package.json')
  const packageJson = readJson(pkgPath)
  const deps = {
    ...(packageJson?.dependencies as Record<string, string> | undefined),
    ...(packageJson?.devDependencies as Record<string, string> | undefined),
  }

  const has = (name: string) => Boolean(deps[name])
  const hasReact = has('react')
  const hasVue = has('vue') || has('nuxt')

  // Prefer explicit config files
  const viteConfig = firstExisting(root, [
    'vite.config.ts',
    'vite.config.mts',
    'vite.config.js',
    'vite.config.mjs',
    'vite.config.cjs',
  ])
  const nextConfig = firstExisting(root, [
    'next.config.ts',
    'next.config.mjs',
    'next.config.js',
    'next.config.cjs',
  ])
  const nuxtConfig = firstExisting(root, [
    'nuxt.config.ts',
    'nuxt.config.mts',
    'nuxt.config.js',
    'nuxt.config.mjs',
  ])
  const webpackConfig = firstExisting(root, [
    'webpack.config.ts',
    'webpack.config.js',
    'webpack.config.mjs',
    'webpack.config.cjs',
  ])

  if (has('nuxt') || nuxtConfig) {
    return { framework: 'nuxt', packageJson, configFile: nuxtConfig, hasReact, hasVue }
  }
  if (has('next') || nextConfig) {
    return { framework: 'next', packageJson, configFile: nextConfig, hasReact, hasVue }
  }
  if (has('vite') || viteConfig) {
    return { framework: 'vite', packageJson, configFile: viteConfig, hasReact, hasVue }
  }
  if (has('webpack') || has('webpack-dev-server') || webpackConfig) {
    return { framework: 'webpack', packageJson, configFile: webpackConfig, hasReact, hasVue }
  }

  const html = firstExisting(root, ['index.html', 'public/index.html'])
  if (html) {
    return { framework: 'html', packageJson, configFile: html, hasReact, hasVue }
  }

  return { framework: 'unknown', packageJson, configFile: null, hasReact, hasVue }
}
