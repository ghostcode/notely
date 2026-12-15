import { app, BrowserWindow, globalShortcut, Tray, Menu, screen, ipcMain, nativeImage } from 'electron'
import { join } from 'path'
import { existsSync } from 'fs'

let mainWindow = null
let tray = null
let isDocked = false
let dockEdge = null // 'left' | 'right' | 'top'
let isAlwaysOnTop = false
let expandBounds = null // 展开前的窗口位置

const IS_DEV = !app.isPackaged && !!process.env['ELECTRON_RENDERER_URL']

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 700,
    minWidth: 380,
    minHeight: 280,
    show: false,
    frame: false,
    transparent: false,
    backgroundColor: '#1e1e2e',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  if (IS_DEV) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // 窗口移动时检测贴边
  mainWindow.on('moved', () => {
    if (mainWindow && !isDocked) checkDocking()
  })

  // 关闭时隐藏到托盘
  mainWindow.on('close', (e) => {
    if (app.isQuitting) return
    e.preventDefault()
    mainWindow.hide()
  })
}

function registerGlobalShortcuts() {
  globalShortcut.register('CommandOrControl+Alt+N', () => {
    if (!mainWindow) return
    if (mainWindow.isVisible()) {
      mainWindow.hide()
    } else {
      mainWindow.show()
      mainWindow.focus()
    }
  })
  // Esc 隐藏由渲染进程 keydown 处理（仅窗口聚焦时）
}

function getTrayIcon() {
  const iconPath = join(__dirname, '../../resources/icon.png')
  if (existsSync(iconPath)) {
    const img = nativeImage.createFromPath(iconPath)
    if (!img.isEmpty()) return img
  }
  // 容错：生成一个 16x16 纯色图标
  return nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAOklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6o5GgCEAZ2kQHQXgHsBO5V5FMDgGgCQEBAgA1QnQdW5bX7wAAAABJRU5ErkJggg=='
  )
}

function createTray() {
  tray = new Tray(getTrayIcon())
  tray.setToolTip('轻记 Notely')
  rebuildTrayMenu()

  tray.on('double-click', () => {
    mainWindow?.show()
    mainWindow?.focus()
  })
}

function rebuildTrayMenu() {
  if (!tray) return
  const contextMenu = Menu.buildFromTemplate([
    { label: '新建便签', click: () => { mainWindow?.show(); mainWindow?.focus(); mainWindow?.webContents.send('create-note') } },
    { label: '显示主界面', click: () => { mainWindow?.show(); mainWindow?.focus() } },
    { type: 'separator' },
    { label: isAlwaysOnTop ? '取消置顶' : '置顶窗口', click: () => toggleTop() },
    { type: 'separator' },
    { label: '彻底退出', click: () => { app.isQuitting = true; app.quit() } }
  ])
  tray.setContextMenu(contextMenu)
}

function toggleTop() {
  if (!mainWindow) return false
  isAlwaysOnTop = !isAlwaysOnTop
  mainWindow.setAlwaysOnTop(isAlwaysOnTop, 'floating')
  rebuildTrayMenu()
  return isAlwaysOnTop
}

// ===== 贴边隐藏 =====
const EDGE_THRESHOLD = 8
const DOCK_STRIP = 6

function checkDocking() {
  if (!mainWindow) return
  const bounds = mainWindow.getBounds()
  const display = screen.getDisplayMatching(bounds)
  const { x, y, width, height } = display.workArea

  if (bounds.x <= x + EDGE_THRESHOLD) {
    dock('left', { x, y: bounds.y, width: DOCK_STRIP, height: bounds.height }, bounds)
  } else if (bounds.x + bounds.width >= x + width - EDGE_THRESHOLD) {
    dock('right', { x: x + width - DOCK_STRIP, y: bounds.y, width: DOCK_STRIP, height: bounds.height }, bounds)
  } else if (bounds.y <= y + EDGE_THRESHOLD) {
    dock('top', { x: bounds.x, y, width: bounds.width, height: DOCK_STRIP }, bounds)
  }
}

function dock(edge, stripBounds, fullBounds) {
  if (isDocked && dockEdge === edge) return
  isDocked = true
  dockEdge = edge
  expandBounds = fullBounds
  mainWindow.setBounds(stripBounds)
}

function expandDocked() {
  if (!isDocked || !mainWindow) return
  mainWindow.setBounds(expandBounds)
}

function collapseDocked() {
  if (!isDocked || !mainWindow) return
  const display = screen.getDisplayMatching(expandBounds)
  const { x, y, width, height } = display.workArea
  if (dockEdge === 'left') mainWindow.setBounds({ x, y: expandBounds.y, width: DOCK_STRIP, height: expandBounds.height })
  else if (dockEdge === 'right') mainWindow.setBounds({ x: x + width - DOCK_STRIP, y: expandBounds.y, width: DOCK_STRIP, height: expandBounds.height })
  else if (dockEdge === 'top') mainWindow.setBounds({ x: expandBounds.x, y, width: expandBounds.width, height: DOCK_STRIP })
}

// ===== IPC =====
function setupIPC() {
  ipcMain.handle('is-electron', () => true)

  ipcMain.handle('toggle-always-on-top', () => toggleTop())
  ipcMain.handle('get-always-on-top', () => isAlwaysOnTop)

  ipcMain.handle('window-minimize', () => mainWindow?.minimize())
  ipcMain.handle('window-maximize', () => {
    if (mainWindow?.isMaximized()) mainWindow.unmaximize()
    else mainWindow?.maximize()
  })
  ipcMain.handle('window-close', () => mainWindow?.hide())
  ipcMain.handle('window-is-maximized', () => mainWindow?.isMaximized())
  ipcMain.handle('minimize-to-tray', () => mainWindow?.hide())

  ipcMain.handle('set-auto-launch', (_e, enabled) => {
    app.setLoginItemSettings({ openAtLogin: !!enabled })
  })
  ipcMain.handle('get-auto-launch', () => app.getLoginItemSettings().openAtLogin)

  ipcMain.handle('dock-expand', () => expandDocked())
  ipcMain.handle('dock-collapse', () => collapseDocked())
  ipcMain.handle('is-docked', () => isDocked)
  ipcMain.handle('get-dock-edge', () => dockEdge)
}

app.whenReady().then(() => {
  createWindow()
  registerGlobalShortcuts()
  createTray()
  setupIPC()
})

app.on('window-all-closed', () => { /* 保持托盘运行 */ })
app.on('before-quit', () => { app.isQuitting = true; globalShortcut.unregisterAll() })
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
  else { mainWindow?.show(); mainWindow?.focus() }
})
