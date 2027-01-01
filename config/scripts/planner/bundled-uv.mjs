// Downloads the pinned uv that packaged builds ship as resources/bin/uv for the planner engine.
import { chmodSync, copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fetchPinnedFile } from '../orcad-distribution/prebuilds/pinned-node-downloads.mjs'
import { extract } from '../node-runtime/archive-identity/update-node-runtime-pin.mjs'
import { isDirectInvocation } from '../tool-invocation/script-entry-detection.mjs'

export const UV_VERSION = '0.13.4'

const UV_ASSETS = {
  'linux-x64': {
    archive: 'uv-x86_64-unknown-linux-gnu.tar.gz',
    sha256: '2b428396f12572d4429cf210ca234dd599a33b3af0958a4d5ed569d63e3f344f'
  },
  'linux-arm64': {
    archive: 'uv-aarch64-unknown-linux-gnu.tar.gz',
    sha256: '1ae72b4718729e2ccc4f1ae2c6d1e531ca8467800e0546e9130b3886023a60ab'
  },
  'darwin-x64': {
    archive: 'uv-x86_64-apple-darwin.tar.gz',
    sha256: '7be2dcd316122f4b3e5a0a7889f6248266c14425374e105ff7dc9779184603a6'
  },
  'darwin-arm64': {
    archive: 'uv-aarch64-apple-darwin.tar.gz',
    sha256: 'e0b1d4743ce64c55d9f0f4a444afa6b81125680070ee04e853fcd0f6c1ebf8f1'
  },
  'win32-x64': {
    archive: 'uv-x86_64-pc-windows-msvc.zip',
    sha256: 'ccec7508a07d9933d7cb1261880633efcf1f30d6e6eddab21823f1dae6f23225'
  },
  'win32-arm64': {
    archive: 'uv-aarch64-pc-windows-msvc.zip',
    sha256: 'c4bc5a9534b2bb6a12fe29ea748445e1a6f9cb7bb275211c4fb74c52ecf317a5'
  }
}

const ROOT = resolve(import.meta.dirname, '../../..')

/** Stages out/uv/<platform>-<arch>/uv[.exe] for electron-builder's extraResources. */
export async function ensureBundledUv(platform, arch) {
  const asset = UV_ASSETS[`${platform}-${arch}`]
  if (!asset) {
    throw new Error(`No pinned uv for ${platform}-${arch}`)
  }
  const cache = join(ROOT, 'out', 'uv-cache', UV_VERSION)
  const archive = await fetchPinnedFile({
    url: `https://github.com/astral-sh/uv/releases/download/${UV_VERSION}/${asset.archive}`,
    destination: join(cache, asset.archive),
    sha256: asset.sha256
  })
  const binary = platform === 'win32' ? 'uv.exe' : 'uv'
  const folder = asset.archive.replace(/\.(tar\.gz|zip)$/, '')
  // The Unix tarballs nest the binary under a folder; the Windows zips are flat.
  const member = platform === 'win32' ? binary : `${folder}/${binary}`
  const unpacked = join(cache, folder)
  rmSync(unpacked, { recursive: true, force: true })
  extract(archive, unpacked, member)
  const staged = join(ROOT, 'out', 'uv', `${platform}-${arch}`, binary)
  mkdirSync(join(staged, '..'), { recursive: true })
  copyFileSync(join(unpacked, member), staged)
  if (platform !== 'win32') {
    chmodSync(staged, 0o755)
  }
  return staged
}

if (isDirectInvocation(import.meta.url, process.argv[1])) {
  console.log(
    await ensureBundledUv(process.argv[2] ?? process.platform, process.argv[3] ?? process.arch)
  )
}
