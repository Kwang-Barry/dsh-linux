/**
 * Strict SemVer 2.0.0 comparator and upstream tag selector for DSH Linux auto-sync.
 *
 * Unlike GNU `sort -V` (which incorrectly sorts `0.4.0-rc.1` after `0.4.0`), this helper
 * enforces SemVer 2.0.0 precedence where final releases always sort higher than prereleases
 * of the same major.minor.patch tuple.
 */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SEMVER_PATTERN = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$/u
const NUMERIC_IDENTIFIER = /^(?:0|[1-9]\d*)$/u

/**
 * Parse a SemVer 2.0.0 version string.
 * @param {string} raw - Version string with optional leading `v`.
 * @returns {{ major: number, minor: number, patch: number, prerelease: readonly (number | string)[] } | undefined} Parsed tuple or undefined if invalid.
 */
export function parseSemver(raw) {
  const match = SEMVER_PATTERN.exec(raw.trim())
  if (!match) return undefined
  const prerelease = match[4] === undefined
    ? []
    : match[4].split('.').map(part => (NUMERIC_IDENTIFIER.test(part) ? Number(part) : part))
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease,
  }
}

/**
 * Compare two SemVer 2.0.0 version strings.
 * @param {string} left - First version string.
 * @param {string} right - Second version string.
 * @returns {-1 | 0 | 1} Ordering sign.
 */
export function compareSemver(left, right) {
  const a = parseSemver(left)
  const b = parseSemver(right)
  if (a === undefined) throw new Error(`Invalid SemVer version: ${JSON.stringify(left)}`)
  if (b === undefined) throw new Error(`Invalid SemVer version: ${JSON.stringify(right)}`)

  for (const key of /** @type {const} */ (['major', 'minor', 'patch'])) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1
  }

  const aPre = a.prerelease
  const bPre = b.prerelease
  if (aPre.length === 0 && bPre.length === 0) return 0
  if (aPre.length === 0) return 1
  if (bPre.length === 0) return -1

  const limit = Math.min(aPre.length, bPre.length)
  for (let i = 0; i < limit; i++) {
    const leftId = aPre[i]
    const rightId = bPre[i]
    if (leftId === rightId) continue
    if (typeof leftId === 'number' && typeof rightId === 'number') {
      return leftId < rightId ? -1 : 1
    }
    if (typeof leftId === 'number') return -1
    if (typeof rightId === 'number') return 1
    return leftId < rightId ? -1 : 1
  }

  if (aPre.length === bPre.length) return 0
  return aPre.length < bPre.length ? -1 : 1
}

/**
 * Select the highest SemVer tag matching a given prefix from tag names or `git ls-remote` lines.
 * @param {readonly string[]} lines - Tag names or `git ls-remote --tags --refs` output lines.
 * @param {string} prefix - Required tag prefix (defaults to `dsh-v`).
 * @returns {{ tag: string, version: string } | undefined} Highest matching tag and stripped version.
 */
export function pickLatestUpstreamTag(lines, prefix = 'dsh-v') {
  /** @type {{ tag: string, version: string } | undefined} */
  let best
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    const refMatch = /refs\/tags\/([^\s^]+)$/u.exec(line)
    const tag = refMatch ? refMatch[1] : line
    if (!tag.startsWith(prefix)) continue
    const version = tag.slice(prefix.length)
    if (parseSemver(version) === undefined) continue
    if (best === undefined || compareSemver(version, best.version) > 0) {
      best = { tag, version }
    }
  }
  return best
}

/**
 * Read and validate the pnpm `packageManager` field from a package.json file.
 * @param {string} manifestPath - Path to root package.json.
 * @returns {string} Validated `pnpm@<version>` string.
 */
export function readPnpmPackageManager(manifestPath) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const pm = typeof manifest.packageManager === 'string' ? manifest.packageManager.trim() : ''
  if (!/^pnpm@[0-9A-Za-z.+-]+$/u.test(pm)) {
    throw new Error(`Expected pnpm packageManager in ${manifestPath}, got ${JSON.stringify(pm)}`)
  }
  return pm
}

function runCli(argv) {
  const [command, ...rest] = argv
  if (command === 'latest-from-stdin') {
    let prefix = 'dsh-v'
    let field
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === '--prefix' && rest[i + 1]) { prefix = rest[++i]; continue }
      if (rest[i] === '--field' && rest[i + 1]) { field = rest[++i]; continue }
      throw new Error(`Unknown option: ${rest[i]}`)
    }
    const stdin = readFileSync(0, 'utf8')
    const latest = pickLatestUpstreamTag(stdin.split(/\r?\n/u), prefix)
    if (latest === undefined) {
      throw new Error(`No valid SemVer tags found with prefix ${JSON.stringify(prefix)}`)
    }
    if (field === 'tag') process.stdout.write(`${latest.tag}\n`)
    else if (field === 'version') process.stdout.write(`${latest.version}\n`)
    else process.stdout.write(`${JSON.stringify(latest)}\n`)
    return
  }

  if (command === 'compare') {
    const [current, target] = rest
    if (!current || !target) throw new Error('usage: semver-sync.mjs compare <current> <target>')
    const order = compareSemver(current, target)
    process.stdout.write(order < 0 ? 'update\n' : order === 0 ? 'equal\n' : 'behind\n')
    return
  }

  if (command === 'package-manager') {
    const manifestPath = resolve(rest[0] ?? 'package.json')
    process.stdout.write(`${readPnpmPackageManager(manifestPath)}\n`)
    return
  }

  throw new Error('usage: semver-sync.mjs <latest-from-stdin|compare|package-manager> [...]')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli(process.argv.slice(2))
}
