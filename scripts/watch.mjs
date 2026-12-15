import { watch } from 'fs'
import { spawn } from 'child_process'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

let building = false
let pending = false
let timer = null

function runBuild() {
  return new Promise((resolveBuild) => {
    if (building) {
      pending = true
      resolveBuild()
      return
    }
    building = true
    const isWin = process.platform === 'win32'
    const npmCmd = isWin ? 'npm.cmd' : 'npm'
    const child = spawn(npmCmd, ['run', 'build'], {
      cwd: root,
      stdio: 'inherit',
      shell: isWin
    })
    child.on('exit', (code) => {
      building = false
      if (code === 0) {
        console.log(`\n[watch] 构建完成 ${new Date().toLocaleTimeString()}，等待文件变化...\n`)
      }
      resolveBuild()
      if (pending) {
        pending = false
        runBuild()
      }
    })
    child.on('error', (err) => {
      building = false
      console.error('[watch] 构建进程启动失败:', err.message)
      resolveBuild()
    })
  })
}

function scheduleBuild(changedPath) {
  clearTimeout(timer)
  timer = setTimeout(() => {
    console.log(`[watch] 检测到变化: ${changedPath}`)
    runBuild()
  }, 400) // 400ms 防抖，编辑器多次保存合并为一次构建
}

async function main() {
  console.log('[watch] 首次全量构建...\n')
  await runBuild()

  // 首次构建完成后再开启监听，避免把构建期间的文件活动误判为变化
  const watchTargets = [
    resolve(root, 'src'),
    resolve(root, 'electron.vite.config.js')
  ]
  for (const target of watchTargets) {
    try {
      watch(target, { recursive: true }, (_event, filename) => {
        scheduleBuild(filename || target)
      })
      console.log(`[watch] 监听: ${target}`)
    } catch (err) {
      console.error(`[watch] 无法监听 ${target}:`, err.message)
    }
  }
  console.log('\n[watch] 就绪，修改 src 下的文件将自动重建。\n')
}

main()

process.on('SIGINT', () => {
  console.log('\n[watch] 已停止')
  process.exit(0)
})
