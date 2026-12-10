import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

// Guards against the "wired to a URL that does not exist" class of bug:
// every fetch('/api/...') and every href="/..." in app/ and components/
// must resolve to a route or page under app/. Dynamic segments ([id]) are
// allowed to match any single segment, and a target that is a static prefix
// of a dynamic route matches it (e.g. /pay matches /pay/[orderId]).

const ROOT = path.resolve(__dirname, '..')
const APP_DIR = path.join(ROOT, 'app')
const COMPONENTS_DIR = path.join(ROOT, 'components')

function listFiles(dir: string): string[] {
  let result: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) result = result.concat(listFiles(full))
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) result.push(full)
  }
  return result
}

type Pattern = { segments: string[]; file: string }

function loadPatterns(): { pages: Pattern[]; routes: Pattern[] } {
  const pages: Pattern[] = []
  const routes: Pattern[] = []
  for (const file of listFiles(APP_DIR)) {
    const rel = path.relative(APP_DIR, file)
    const base = path.basename(file)
    if (base === 'page.tsx') {
      const segments = rel === 'page.tsx' ? [] : path.dirname(rel).split(path.sep)
      pages.push({ segments, file: rel })
    } else if (base === 'route.ts') {
      const segments = path.dirname(rel).split(path.sep)
      routes.push({ segments, file: rel })
    }
  }
  return { pages, routes }
}

function isDynamic(segment: string): boolean {
  return segment.startsWith('[') && segment.endsWith(']') && segment.length > 2
}

// target must be a prefix of pattern, and every pattern segment beyond the
// target must be dynamic (supplied at runtime).
function matches(target: string[], pattern: string[]): boolean {
  if (target.length > pattern.length) return false
  for (let i = 0; i < target.length; i++) {
    if (pattern[i] !== target[i] && !isDynamic(pattern[i])) return false
  }
  for (let i = target.length; i < pattern.length; i++) {
    if (!isDynamic(pattern[i])) return false
  }
  return true
}

// Extract the first string/template-literal argument of a fetch(...) call.
function fetchTargets(source: string): string[] {
  const targets: string[] = []
  const re = /\bfetch\s*\(\s*(`[^`]*`|'[^']*'|"[^"]*")/g
  let match: RegExpExecArray | null
  while ((match = re.exec(source)) !== null) {
    let raw = match[1]
    const isTemplate = raw.startsWith('`')
    raw = raw.slice(1, -1)
    // Template literals bind values at runtime; the static prefix is the route.
    if (isTemplate) raw = raw.split('${')[0]
    // Drop query strings.
    raw = raw.split('?')[0]
    if (raw.startsWith('/api/')) targets.push(raw)
  }
  return targets
}

// Extract static href values. Dynamically bound hrefs (href={x}) are skipped.
function hrefs(source: string): string[] {
  const links: string[] = []
  const re = /\bhref\s*=\s*\{?\s*(`[^`]*`|'[^']*'|"[^"]*")/g
  let match: RegExpExecArray | null
  while ((match = re.exec(source)) !== null) {
    let raw = match[1]
    const isTemplate = raw.startsWith('`')
    raw = raw.slice(1, -1)
    if (isTemplate) raw = raw.split('${')[0]
    raw = raw.split('?')[0]
    if (raw.startsWith('/') && !raw.startsWith('//')) links.push(raw)
  }
  return links
}

const { pages, routes } = loadPatterns()

function assertResolves(targets: string[], kind: 'fetch' | 'href'): void {
  for (const target of targets) {
    const segments = target.split('/').filter(Boolean)
    const patterns = target.startsWith('/api/') ? routes : pages
    const hit = patterns.find((p) => matches(segments, p.segments))
    expect(hit, `${kind} ${target} has no matching route or page under app/`).toBeDefined()
  }
}

describe('URL coverage: every fetch and href resolves to a route or page', () => {
  it('covers app/ and components/', () => {
    const fetchTargetsAll: string[] = []
    const hrefsAll: string[] = []
    for (const dir of [APP_DIR, COMPONENTS_DIR]) {
      for (const file of listFiles(dir)) {
        const source = fs.readFileSync(file, 'utf8')
        fetchTargetsAll.push(...fetchTargets(source))
        hrefsAll.push(...hrefs(source))
      }
    }
    assertResolves(fetchTargetsAll, 'fetch')
    assertResolves(hrefsAll, 'href')
  })
})
