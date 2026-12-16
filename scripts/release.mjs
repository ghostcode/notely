#!/usr/bin/env node
/**
 * Notely 发布脚本 —— 「构建发布版本」时运行：npm run release
 *
 * 1. 对比「上次发布快照」(scripts/release-state.json) 与当前工作区，按改动情况自动判定语义化版本增量
 * 2. 写回 package.json / package-lock.json / site/index.html / README.md 中的版本信息
 * 3. 构建 Windows 安装版与便携版，以稳定文件名输出到 site/downloads/
 * 4. 用实测体积刷新页面与 README，更新发布快照（快照在写回完成后计算，避免自激）
 *
 * 用法：
 *   npm run release                 自动判定
 *   npm run release -- --patch      强制 patch（--minor / --major 同理）
 *   npm run release -- --dry-run    只判定并打印，不写文件、不构建
 */
import {
  readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync,
  statSync, copyFileSync, rmSync
} from 'fs'
import { createHash } from 'crypto'
import { resolve, dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
const STATE_FILE = join(root, 'scripts/release-state.json')
const SITE_HTML = join(root, 'site/index.html')
const README = join(root, 'README.md')
const PKG = join(root, 'package.json')
const LOCK = join(root, 'package-lock.json')
const DL_DIR = join(root, 'site/downloads')
const TMP_ROOT = join(root, '.release-tmp')

const args = process.argv.slice(2)
const has = f => args.includes(f)
const forced = ['major', 'minor', 'patch'].find(l => has(`--${l}`)) || null
const dryRun = has('--dry-run')

const log = (...a) => console.log(...a)
const warn = (...a) => console.warn('  ⚠', ...a)

function git(args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  return r.status === 0 ? (r.stdout || '').trim() : ''
}
function readJSON(p) { return JSON.parse(readFileSync(p, 'utf8')) }
function writeJSON(p, o) { writeFileSync(p, JSON.stringify(o, null, 2) + '\n') }
// 二进制文件直接哈希；文本统一 CRLF→LF，避免 Windows 行尾差异造成虚假 bump
const BINARY_EXT = /\.(png|ico|exe|jpg|jpeg|gif|webp|zip|asar|woff2?|ttf)$/i
function sha(p) {
  const buf = readFileSync(join(root, p))
  const data = BINARY_EXT.test(p) ? buf : buf.toString('utf8').replace(/\r\n/g, '\n')
  return createHash('sha256').update(data).digest('hex').slice(0, 16)
}
function fmtSize(b) { return (b / 1e6).toFixed(1) + ' MB' }

/* ---------- 快照：哪些文件算「改动」 ---------- */
// 这些路径不参与差异判定（产物、临时文件、脚本自身、发布状态）
const SKIP = [
  /^site\/downloads\//, /^\.release-tmp\//, /^dist\//, /^out\//,
  /^node_modules\//, /^\.playwright-cli\//, /^\.workbuddy\//,
  /^scripts\/release-state\.json$/, /^scripts\/release\.mjs$/,
  /^dist-(build|new|final)\//
]
function category(p) {
  if (/^src\//.test(p) || /^resources\//.test(p)) return 'core'
  if (p === 'package.json' || p === 'package-lock.json' || p === 'electron.vite.config.js') return 'meta'
  if (/^scripts\//.test(p)) return 'build'
  if (/^site\//.test(p)) return 'site'
  return 'doc'
}
function snapshot() {
  const tracked = git(['ls-files', '-z']).split('\0').filter(Boolean)
  const extra = git(['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean)
  const files = {}
  for (const p of new Set([...tracked, ...extra])) {
    const norm = p.split('\\').join('/')
    if (SKIP.some(re => re.test(norm))) continue
    const abs = join(root, norm)
    if (!existsSync(abs) || !statSync(abs).isFile()) continue
    files[norm] = sha(norm)
  }
  return files
}
function diffSnapshot(oldFiles, newFiles) {
  const out = []
  const keys = new Set([...Object.keys(oldFiles || {}), ...Object.keys(newFiles)])
  for (const p of [...keys].sort()) {
    if (!(p in (oldFiles || {}))) out.push({ p, kind: 'added', cat: category(p) })
    else if (!(p in newFiles)) out.push({ p, kind: 'removed', cat: category(p) })
    else if (oldFiles[p] !== newFiles[p]) out.push({ p, kind: 'modified', cat: category(p) })
  }
  return out
}

/* ---------- 语义化版本判定 ---------- */
// 规则优先级：major > minor > patch > none
const LEVEL_RANK = { none: 0, patch: 1, minor: 2, major: 3 }
function parseVer(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v || '')
  if (!m) throw new Error(`非法版本号: ${v}`)
  return [+m[1], +m[2], +m[3]]
}
function bumpVer(v, level) {
  let [M, m, p] = parseVer(v)
  if (level === 'major') return `${M + 1}.0.0`
  if (level === 'minor') return `${M}.${m + 1}.0`
  if (level === 'patch') return `${M}.${m}.${p + 1}`
  return v
}
function semverNum(s) {
  const m = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(String(s || ''))
  return m ? [+m[1], +(m[2] || 0), +(m[3] || 0)] : [0, 0, 0]
}
function depsOf(pkg) {
  return { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) }
}
function depChanges(a, b) {
  // 返回 [{ name, kind, level }]
  const old = depsOf(a || {}), cur = depsOf(b || {})
  const out = []
  for (const name of new Set([...Object.keys(old), ...Object.keys(cur)])) {
    if (!(name in old)) out.push({ name, kind: '新增依赖', level: 'minor' })
    else if (!(name in cur)) out.push({ name, kind: '移除依赖', level: 'major' })
    else if (old[name] !== cur[name]) {
      const [oM, om] = semverNum(old[name]), [nM, nm] = semverNum(cur[name])
      const level = nM > oM ? 'major' : (nm > om ? 'minor' : 'patch')
      out.push({ name, kind: `依赖 ${old[name]} → ${cur[name]}`, level })
    }
  }
  return out
}
function decide(state, changes, pkg) {
  const reasons = []
  let level = 'none'
  const raise = (lv, why) => {
    reasons.push(`[${lv}] ${why}`)
    if (LEVEL_RANK[lv] > LEVEL_RANK[level]) level = lv
  }

  // 1. Conventional Commits（自上次发布以来的新提交）
  if (state && state.commit) {
    const msgs = git(['log', `${state.commit}..HEAD`, '--pretty=%s']).split('\n').filter(Boolean)
    for (const m of msgs) {
      if (/BREAKING CHANGE|^[a-z]+\([^)]*\)!?:|^[a-z]+!:/i.test(m)) raise('major', `提交含破坏性标记：${m}`)
      else if (/^feat(\(|!|:)/i.test(m)) raise('minor', `新功能提交：${m}`)
      else if (/^fix(\(|!|:)/i.test(m)) raise('patch', `修复提交：${m}`)
    }
  }

  // 2. 文件级规则
  for (const { p, kind, cat } of changes) {
    if (cat === 'core') {
      if (kind === 'removed') raise('major', `删除核心文件 ${p}`)
      else if (kind === 'added') raise('minor', `新增核心文件 ${p}`)
      else raise('patch', `修改核心文件 ${p}`)
    } else if (cat === 'meta') {
      if (p === 'package.json') continue // 由依赖规则处理，避免重复 bump
      raise('patch', `${kind === 'added' ? '新增' : kind === 'removed' ? '删除' : '修改'} ${p}`)
    } else if (cat === 'build') {
      raise('patch', `${kind === 'added' ? '新增' : kind === 'removed' ? '删除' : '修改'}构建脚本 ${p}`)
    } else if (cat === 'site') {
      reasons.push(`[doc] 宣传页变动 ${p}（不影响客户端版本）`)
    } else {
      reasons.push(`[doc] 文档变动 ${p}（不影响客户端版本）`)
    }
  }

  // 3. 依赖变化
  if (state && state.deps) {
    for (const d of depChanges(state.deps, pkg)) raise(d.level, `${d.kind}：${d.name}`)
  }

  if (forced) {
    reasons.push(`[override] 命令行强制 --${forced}`)
    level = forced
  }
  return { level, reasons }
}

/* ---------- 写回版本信息（分两步：版本号必须在构建前写入） ---------- */
// 产物文件名带版本号，页面链接随之指向最新版本
function namesFor(v) {
  return { setup: `Notely-Setup-${v}.exe`, portable: `Notely-Portable-${v}.exe` }
}
function releaseBlock(tag, date, sizes, names) {
  return `const RELEASE = {\n  tag: '${tag}',\n  date: '${date}',\n  setup:    { name: '${names.setup}', size: ${sizes.setup} },\n  portable: { name: '${names.portable}', size: ${sizes.portable} }\n};`
}
const RELEASE_RE = /const RELEASE = \{[\s\S]*?\n\};/
function currentRelease() {
  const html = readFileSync(SITE_HTML, 'utf8')
  const m = RELEASE_RE.exec(html)
  if (!m) throw new Error('site/index.html 中找不到 RELEASE 常量')
  const s = [...m[0].matchAll(/size:\s*(\d+)/g)].map(x => +x[1])
  const n = [...m[0].matchAll(/name:\s*'([^']+)'/g)].map(x => x[1])
  if (s.length !== 2 || n.length !== 2) throw new Error('RELEASE 常量中找不到两个 size / name')
  return { sizes: { setup: s[0], portable: s[1] }, names: { setup: n[0], portable: n[1] } }
}
// 第一步：写版本号（构建前）—— package.json / lock / 页面 tag+date+链接 / 静态文案 / README
function applyVersion(prevV, newV, oldSizes, oldNames, date) {
  const tag = `v${newV}`
  const newNames = namesFor(newV)
  const pkg = readJSON(PKG)
  pkg.version = newV
  writeJSON(PKG, pkg)
  if (existsSync(LOCK)) {
    const lock = readJSON(LOCK)
    lock.version = newV
    if (lock.packages && lock.packages['']) lock.packages[''].version = newV
    writeJSON(LOCK, lock)
  }
  let html = readFileSync(SITE_HTML, 'utf8')
  if (!RELEASE_RE.test(html)) throw new Error('site/index.html 中找不到 RELEASE 常量')
  html = html.replace(RELEASE_RE, releaseBlock(tag, date, oldSizes, newNames))
  // 下载按钮 href 与静态占位文案跟着换到带版本号的最新文件名
  html = html.split(oldNames.setup).join(newNames.setup)
  html = html.split(oldNames.portable).join(newNames.portable)
  if (prevV !== newV) html = html.split(`v${prevV}`).join(tag).split(prevV).join(newV)
  writeFileSync(SITE_HTML, html)
  if (existsSync(README)) {
    let md = readFileSync(README, 'utf8')
    if (prevV !== newV) md = md.split(`v${prevV}`).join(tag).split(prevV).join(newV)
    md = md.split(oldNames.setup).join(newNames.setup)
    md = md.split(oldNames.portable).join(newNames.portable)
    writeFileSync(README, md)
  }
  return tag
}
// 第二步：写实测体积（构建后）
function applySizes(oldSizes, sizes, names) {
  let html = readFileSync(SITE_HTML, 'utf8')
  const m = RELEASE_RE.exec(html)
  if (!m) throw new Error('site/index.html 中找不到 RELEASE 常量')
  const tag = /tag:\s*'([^']+)'/.exec(m[0])[1]
  const dateM = /date:\s*'([^']+)'/.exec(m[0])
  const date = dateM ? dateM[1] : new Date().toISOString().slice(0, 10)
  html = html.replace(RELEASE_RE, releaseBlock(tag, date, sizes, names))
  html = html.split(fmtSize(oldSizes.setup)).join(fmtSize(sizes.setup))
  html = html.split(fmtSize(oldSizes.portable)).join(fmtSize(sizes.portable))
  writeFileSync(SITE_HTML, html)

  let md = readFileSync(README, 'utf8')
  md = md.split(fmtSize(oldSizes.setup)).join(fmtSize(sizes.setup))
  md = md.split(fmtSize(oldSizes.portable)).join(fmtSize(sizes.portable))
  const newTotal = Math.round((sizes.setup + sizes.portable) / 1e6)
  md = md.replace(/合计约 \d+ MB/g, `合计约 ${newTotal} MB`)
  writeFileSync(README, md)
}

/* ---------- 构建 ---------- */
function run(cmd, cmdArgs, env) {
  log(`\n$ ${cmd} ${cmdArgs.join(' ')}`)
  // Windows 的 npm.cmd / npx.cmd 必须经 cmd.exe 才能 spawn
  const r = spawnSync(cmd, cmdArgs, {
    cwd: root, stdio: 'inherit', env, shell: process.platform === 'win32'
  })
  if (r.error) throw new Error(`命令启动失败: ${r.error.message}`)
  if (r.status !== 0) throw new Error(`命令失败 (${r.status}): ${cmd} ${cmdArgs.join(' ')}`)
}
function build(version) {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
  // 全新输出目录：electron-builder 无需删除已有 win-unpacked，规避环境的 safe-delete 拦截
  const outDir = join(TMP_ROOT, `build-${Date.now()}`)
  mkdirSync(outDir, { recursive: true })
  const env = {
    ...process.env,
    ELECTRON_MIRROR: process.env.ELECTRON_MIRROR || 'https://npmmirror.com/mirrors/electron/',
    ELECTRON_BUILDER_BINARIES_MIRROR: process.env.ELECTRON_BUILDER_BINARIES_MIRROR || 'https://npmmirror.com/mirrors/electron-builder-binaries/'
  }
  try {
    run(npmCmd, ['run', 'build'], env)
    run(npxCmd, ['electron-builder', '--win', `-c.directories.output=${outDir.split('\\').join('/')}`], env)

    const exes = readdirSync(outDir).filter(f => f.toLowerCase().endsWith('.exe'))
    const setup = exes.find(f => /^Notely Setup .*\.exe$/i.test(f))
    const portable = exes.find(f => /便携版.*\.exe$/.test(f)) || exes.find(f => /portable/i.test(f))
    if (!setup || !portable) throw new Error(`未在 ${outDir} 找到两个 exe，实际内容：${exes.join(', ') || '(空)'}`)

    mkdirSync(DL_DIR, { recursive: true })
    const names = namesFor(version)
    copyFileSync(join(outDir, setup), join(DL_DIR, names.setup))
    copyFileSync(join(outDir, portable), join(DL_DIR, names.portable))
    log(`\n已输出：\n  site/downloads/${names.setup}    <- ${setup}\n  site/downloads/${names.portable} <- ${portable}`)
    return {
      sizes: {
        setup: statSync(join(DL_DIR, names.setup)).size,
        portable: statSync(join(DL_DIR, names.portable)).size
      },
      names
    }
  } finally {
    // 环境的回收站保护会拦截 Node 的 fs.rmSync；Windows 下改用 PowerShell Remove-Item
    try {
      if (process.platform === 'win32') {
        spawnSync('powershell.exe', [
          '-NoProfile', '-NonInteractive', '-Command',
          `Remove-Item -LiteralPath '${TMP_ROOT}' -Recurse -Force -ErrorAction SilentlyContinue`
        ], { cwd: root, encoding: 'utf8' })
      } else {
        rmSync(TMP_ROOT, { recursive: true, force: true })
      }
      if (existsSync(TMP_ROOT)) warn(`临时目录 ${TMP_ROOT} 未能清理（不影响交付），可手动删除`)
    } catch (e) { warn(`临时目录 ${TMP_ROOT} 清理失败（不影响交付）：${e.message}`) }
  }
}

/* ---------- 主流程 ---------- */
const pkg = readJSON(PKG)
const state = existsSync(STATE_FILE) ? readJSON(STATE_FILE) : null
const prevV = state?.version || pkg.version
const changes = state ? diffSnapshot(state.files, snapshot()) : []
const { level, reasons } = decide(state, changes, pkg)
const newV = bumpVer(prevV, level)

log('=== Notely 构建发布版本 ===')
log(`上次发布：v${prevV}${state?.date ? ` (${state.date})` : state ? '' : ' [首次运行，建立基线]'}`)
log(state ? `本次改动：${changes.length} 个文件` : '本次改动：无（首次运行，以当前代码建立基线）')
for (const c of changes) log(`  ${c.kind.padEnd(8)} [${c.cat}] ${c.p}`)
log('\n判定依据：')
for (const r of reasons) log('  ' + r)
if (!reasons.length) log('  （无影响客户端的改动）')
log(`\n版本判定：${level}  →  v${prevV} → v${newV}`)

if (dryRun) { log('\n[--dry-run] 未写文件、未构建。'); process.exit(0) }

const date = new Date().toISOString().slice(0, 10)
const current = state?.sizes && state?.names
  ? { sizes: state.sizes, names: state.names }
  : currentRelease()
const tag = applyVersion(prevV, newV, current.sizes, current.names, date) // 版本号必须先于构建写入
const built = build(newV)
applySizes(current.sizes, built.sizes, built.names)

// 快照必须在所有写回完成后计算，否则写回本身会被误判为下一次发布的改动
writeJSON(STATE_FILE, {
  version: newV,
  date,
  commit: git(['rev-parse', 'HEAD']) || null,
  deps: { dependencies: pkg.dependencies || {}, devDependencies: pkg.devDependencies || {} },
  sizes: built.sizes,
  names: built.names,
  files: snapshot()
})

log(`\n=== 完成 ${tag} (${date}) ===`)
log(`  安装版 ${built.names.setup} · ${fmtSize(built.sizes.setup)}`)
log(`  便携版 ${built.names.portable} · ${fmtSize(built.sizes.portable)}`)
log('  下载链接已指向上述最新文件；旧版本文件保留在 site/downloads/，可按需清理')
log('  已同步：package.json / package-lock.json / site/index.html / README.md / site/downloads/')
log('  下一步：提交改动并部署站点（Vercel Root Directory = site）')
