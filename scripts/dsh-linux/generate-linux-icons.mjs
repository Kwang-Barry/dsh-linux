/**
 * Generate a standard freedesktop hicolor PNG icon set (16x16 through 512x512)
 * from the upstream 1024x1024 icon-windows.png.
 *
 * GNOME / GTK's /usr/share/icons/hicolor/index.theme does not declare 1024x1024/apps,
 * so shipping only a 1024x1024 PNG causes menu and Wayland Dock entries to fall back
 * to a generic gear icon.
 */

import { mkdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Standard freedesktop hicolor sizes recognized by Ubuntu/GNOME index.theme. */
export const LINUX_HICOLOR_ICON_SIZES = [16, 24, 32, 48, 64, 128, 256, 512]

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url))
const DEFAULT_SOURCE = join(REPO_ROOT, 'apps', 'desktop', 'resources', 'icon-windows.png')
const DEFAULT_OUTPUT = join(REPO_ROOT, 'apps', 'desktop', '.desktop-build', 'linux-icons')

/**
 * Resize the source PNG into standard hicolor NxN.png files for electron-builder.
 * @param {string} sourcePath - Path to the high-resolution square source PNG.
 * @param {string} outputDir - Destination directory for NxN.png files.
 * @returns {Promise<readonly { size: number, file: string }[]>} Generated icon metadata.
 */
export async function generateLinuxHicolorIcons(
  sourcePath = DEFAULT_SOURCE,
  outputDir = DEFAULT_OUTPUT,
) {
  const desktopRequire = createRequire(join(REPO_ROOT, 'apps', 'desktop', 'package.json'))
  const sharp = desktopRequire('sharp')

  rmSync(outputDir, { recursive: true, force: true })
  mkdirSync(outputDir, { recursive: true })

  /** @type {{ size: number, file: string }[]} */
  const generated = []
  for (const size of LINUX_HICOLOR_ICON_SIZES) {
    const file = join(outputDir, `${String(size)}x${String(size)}.png`)
    await sharp(sourcePath)
      .resize(size, size, { kernel: 'lanczos3' })
      .png({ compressionLevel: 9 })
      .toFile(file)
    generated.push({ size, file })
  }
  return generated
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outputDir = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_OUTPUT
  const sourcePath = process.argv[3] ? resolve(process.argv[3]) : DEFAULT_SOURCE
  const icons = await generateLinuxHicolorIcons(sourcePath, outputDir)
  process.stdout.write(`Generated ${String(icons.length)} Linux hicolor icons in ${outputDir}\n`)
}
