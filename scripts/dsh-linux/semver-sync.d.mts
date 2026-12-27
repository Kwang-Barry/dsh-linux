export interface ParsedSemver {
  readonly major: number
  readonly minor: number
  readonly patch: number
  readonly prerelease: readonly (number | string)[]
}

export function parseSemver(raw: string): ParsedSemver | undefined
export function compareSemver(left: string, right: string): -1 | 0 | 1
export function pickLatestUpstreamTag(
  lines: readonly string[],
  prefix?: string,
): { readonly tag: string; readonly version: string } | undefined
export function readPnpmPackageManager(manifestPath: string): string
