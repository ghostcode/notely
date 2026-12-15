// 环境判断：是否在 Electron 中运行（PWA 优雅降级核心）
export function isElectron() {
  return typeof window !== 'undefined' && !!window.electronAPI
}

export function getElectronAPI() {
  return isElectron() ? window.electronAPI : null
}

// Web/PWA 端降级快捷键
export function setupWebShortcuts(callbacks = {}) {
  if (isElectron()) return
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'n') {
      e.preventDefault()
      callbacks.onWakeUp?.()
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'n' && !e.altKey) {
      e.preventDefault()
      callbacks.onCreateNote?.()
    }
    if (e.key === 'Escape') callbacks.onEscape?.()
  })
}
