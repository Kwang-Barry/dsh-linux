import type { Configuration } from 'app-builder-lib'
import { convertIcon } from 'app-builder-lib/out/util/iconConverter.js'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createElectronBuilderConfig } from '../scripts/electron-builder-config.mjs'
import { localUnsignedPackageEnvironment } from '../scripts/desktop-package-environment.mjs'
import {
  generateLinuxHicolorIcons,
  LINUX_HICOLOR_ICON_SIZES,
} from '../../../scripts/dsh-linux/generate-linux-icons.mjs'
import {
  compareSemver,
  pickLatestUpstreamTag,
  readPnpmPackageManager,
} from '../../../scripts/dsh-linux/semver-sync.mjs'

describe('DSH Linux Ubuntu x64 packaging', () => {
  it('preserves default upstream Linux AppImage config when DSH_LINUX_* env vars are unset', () => {
    const config = createElectronBuilderConfig(
      localUnsignedPackageEnvironment({ PATH: '/usr/bin' }),
      'linux',
      'x64',
    )
    expect(config.appId).toBe('com.deepseek.harness')
    expect(config).toMatchObject({
      productName: 'DeepSeek Harness',
      linux: {
        target: ['AppImage'],
        syncDesktopName: true,
        desktop: {
          entry: {
            StartupNotify: 'true',
          },
        },
      },
    })
    expect(config.publish).toBeNull()
    expect(config.extraMetadata).toMatchObject({
      dshDesktopAppId: 'com.deepseek.harness',
      dshDesktopUpdateChannel: 'stable',
    })
  })

  it('enables Ubuntu .deb + AppImage targets, hicolor icon dir, and generic auto-update feed when configured', () => {
    const updateUrl = 'https://github.com/Kwang-Barry/dsh-linux/releases/latest/download'
    const homepage = 'https://github.com/Kwang-Barry/dsh-linux'
    const iconDir = '/tmp/dsh-linux-icons'
    const env = localUnsignedPackageEnvironment({
      PATH: '/usr/bin',
      DSH_DESKTOP_UPDATE_CHANNEL: 'stable',
      DSH_LINUX_TARGETS: 'AppImage,deb',
      DSH_LINUX_ICON: iconDir,
      DSH_LINUX_UPDATE_URL: updateUrl,
      DSH_LINUX_HOMEPAGE: homepage,
      DSH_LINUX_OFFICIAL_BUILD: '1',
    })
    expect(env.DSH_LINUX_OFFICIAL_BUILD).toBe('1')
    expect(env.DSH_LINUX_TARGETS).toBe('AppImage,deb')
    expect(env.DSH_LINUX_ICON).toBe(iconDir)
    expect(env.DSH_LINUX_UPDATE_URL).toBe(updateUrl)

    const config = createElectronBuilderConfig(env, 'linux', 'x64')
    const typedConfig = config as unknown as Configuration
    expect(config).toMatchObject({
      linux: {
        icon: iconDir,
        target: ['AppImage', 'deb'],
      },
      deb: {
        packageName: 'deepseek-harness',
      },
    })
    expect(typedConfig.deb?.depends).toContain('libgtk-3-0t64 | libgtk-3-0')
    expect(typedConfig.deb?.depends).toContain('libatspi2.0-0t64 | libatspi2.0-0')
    expect(typedConfig.deb?.depends).toContain('libasound2t64 | libasound2')
    expect(typedConfig.deb?.recommends).toContain('libayatana-appindicator3-1 | libappindicator3-1')
    expect(config.extraMetadata).toMatchObject({
      dshDesktopUpdateChannel: 'stable',
      homepage,
    })
    // Upstream DesktopUpdateProvider strictly requires provider === 'generic'.
    expect(config.publish).toEqual([
      { provider: 'generic', url: updateUrl, channel: 'stable' },
    ])
  })

  it('generates standard 16..512 freedesktop hicolor PNG icons that electron-builder resolves without 1024x1024', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-linux-icons-'))
    try {
      const icons = await generateLinuxHicolorIcons(undefined, dir)
      expect(icons.map(item => item.size)).toEqual([...LINUX_HICOLOR_ICON_SIZES])

      const resolved = await convertIcon({
        sources: [dir],
        fallbackSources: [],
        roots: [dir],
        format: 'set',
        outDir: join(dir, 'out'),
      })
      expect(resolved.error).toBeUndefined()
      expect(resolved.icons.map(item => item.size)).toEqual([16, 24, 32, 48, 64, 128, 256, 512])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('ignores blank DSH_LINUX_TARGETS and DSH_LINUX_UPDATE_URL overrides', () => {
    const config = createElectronBuilderConfig(
      localUnsignedPackageEnvironment({
        PATH: '/usr/bin',
        DSH_LINUX_TARGETS: '  ,  ',
        DSH_LINUX_UPDATE_URL: '   ',
      }),
      'linux',
      'x64',
    )
    expect(config).toMatchObject({
      linux: {
        target: ['AppImage'],
      },
    })
    expect(config.publish).toBeNull()
  })
})

describe('DSH Linux SemVer 2.0.0 sync comparator', () => {
  it('ranks final releases above prereleases of the same version (avoiding GNU sort -V bug)', () => {
    expect(compareSemver('0.4.0-rc.1', '0.4.0')).toBe(-1)
    expect(compareSemver('0.4.0', '0.4.0-rc.1')).toBe(1)
    expect(compareSemver('0.4.0-alpha.3', '0.4.0-rc.1')).toBe(-1)
    expect(compareSemver('0.4.0-alpha.2', '0.4.0-alpha.10')).toBe(-1)
    expect(compareSemver('0.3.0-rc.5', '0.4.0-alpha.1')).toBe(-1)
    expect(compareSemver('0.4.0-rc.1', '0.4.0-rc.1')).toBe(0)
  })

  it('picks the true highest SemVer upstream tag from git ls-remote output', () => {
    const lsRemote = [
      '1111111\trefs/tags/dsh-v0.3.0-rc.4',
      '2222222\trefs/tags/dsh-v0.4.0-alpha.1',
      '3333333\trefs/tags/dsh-v0.4.0-rc.1',
      '4444444\trefs/tags/dsh-v0.4.0',
      '5555555\trefs/tags/dsh-v0.4.0-rc.2',
      '6666666\trefs/tags/unrelated-v9.9.9',
    ]
    expect(pickLatestUpstreamTag(lsRemote)).toEqual({
      tag: 'dsh-v0.4.0',
      version: '0.4.0',
    })
  })

  it('reads pnpm packageManager dynamically from package.json', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-linux-pm-'))
    try {
      const manifest = join(dir, 'package.json')
      writeFileSync(manifest, JSON.stringify({ packageManager: 'pnpm@11.28.5' }))
      expect(readPnpmPackageManager(manifest)).toBe('pnpm@11.28.5')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
