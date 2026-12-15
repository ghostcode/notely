import { contextBridge, ipcRenderer } from 'electron'

const api = {
  isElectron: () => ipcRenderer.invoke('is-electron'),
  toggleAlwaysOnTop: () => ipcRenderer.invoke('toggle-always-on-top'),
  getAlwaysOnTop: () => ipcRenderer.invoke('get-always-on-top'),
  minimize: () => ipcRenderer.invoke('window-minimize'),
  maximize: () => ipcRenderer.invoke('window-maximize'),
  close: () => ipcRenderer.invoke('window-close'),
  isMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  minimizeToTray: () => ipcRenderer.invoke('minimize-to-tray'),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('set-auto-launch', enabled),
  getAutoLaunch: () => ipcRenderer.invoke('get-auto-launch'),
  dockExpand: () => ipcRenderer.invoke('dock-expand'),
  dockCollapse: () => ipcRenderer.invoke('dock-collapse'),
  isDocked: () => ipcRenderer.invoke('is-docked'),
  getDockEdge: () => ipcRenderer.invoke('get-dock-edge'),
  onCreateNote: (callback) => ipcRenderer.on('create-note', () => callback())
}

contextBridge.exposeInMainWorld('electronAPI', api)
