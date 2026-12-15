import localforage from 'localforage'

localforage.config({
  driver: localforage.INDEXEDDB,
  name: 'desktopNotes',
  version: 1.0,
  storeName: 'notes',
  description: 'Notely 轻记数据存储'
})

// Note 模型:
// { id, title, content(markdown), tags[], folder, skin, fontSize,
//   createdAt, updatedAt, pinned }
const NOTES_KEY = 'notes_list'
const FOLDERS_KEY = 'folders_list'
const SETTINGS_KEY = 'app_settings'

export async function getAllNotes() {
  return (await localforage.getItem(NOTES_KEY)) || []
}
// 将 Vue 响应式 Proxy 等转成可结构化克隆的纯对象
function toPlain(value) {
  return JSON.parse(JSON.stringify(value))
}

export async function saveAllNotes(notes) {
  await localforage.setItem(NOTES_KEY, toPlain(notes))
  return notes
}
export async function createNote(data = {}) {
  const notes = await getAllNotes()
  const note = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    title: data.title || '新便签',
    content: data.content || '',
    tags: data.tags || [],
    folder: data.folder || null,
    skin: data.skin || 'blue',
    fontSize: data.fontSize || 16,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    pinned: data.pinned || false
  }
  notes.unshift(note)
  await saveAllNotes(notes)
  return note
}
export async function updateNote(id, updates) {
  const notes = await getAllNotes()
  const i = notes.findIndex(n => n.id === id)
  if (i === -1) throw new Error('便签不存在')
  notes[i] = { ...notes[i], ...updates, updatedAt: Date.now() }
  await saveAllNotes(notes)
  return notes[i]
}
export async function deleteNote(id) {
  const notes = await getAllNotes()
  const next = notes.filter(n => n.id !== id)
  await saveAllNotes(next)
  return next
}
export async function getAllTags() {
  const notes = await getAllNotes()
  const set = new Set()
  notes.forEach(n => n.tags.forEach(t => set.add(t)))
  return Array.from(set)
}
export async function searchNotes(query, filters = {}) {
  const notes = await getAllNotes()
  let result = [...notes]
  if (query) {
    const q = query.toLowerCase()
    result = result.filter(n =>
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      n.tags.some(t => t.toLowerCase().includes(q))
    )
  }
  if (filters.tag) result = result.filter(n => n.tags.includes(filters.tag))
  if (filters.folder) result = result.filter(n => n.folder === filters.folder)
  result.sort((a, b) => {
    if (a.pinned !== b.pinned) return b.pinned ? 1 : -1
    return filters.sortBy === 'createdAt'
      ? b.createdAt - a.createdAt
      : b.updatedAt - a.updatedAt
  })
  return result
}

// 文件夹
export async function getFolders() {
  return (await localforage.getItem(FOLDERS_KEY)) || ['默认']
}
export async function saveFolders(folders) {
  await localforage.setItem(FOLDERS_KEY, toPlain(folders))
}
export async function addFolder(name) {
  const folders = await getFolders()
  if (!folders.includes(name)) folders.push(name)
  await saveFolders(folders)
  return folders
}
export async function removeFolder(name) {
  let folders = (await getFolders()).filter(f => f !== name)
  await saveFolders(folders)
  const notes = await getAllNotes()
  notes.forEach(n => { if (n.folder === name) n.folder = null })
  await saveAllNotes(notes)
  return folders
}

// 设置
export async function getSettings() {
  return (await localforage.getItem(SETTINGS_KEY)) || {
    theme: 'light',
    viewMode: 'grid',
    autoLaunch: false,
    globalShortcut: true
  }
}
export async function saveSettings(settings) {
  await localforage.setItem(SETTINGS_KEY, toPlain(settings))
  return settings
}
