<template>
  <div class="window">
    <!-- 标题栏 -->
    <TitleBar
      :theme-icon="effectiveTheme === 'dark' ? 'i-sun' : 'i-moon'"
      @toggle-theme="quickToggleTheme"
      @toggle-top="handleToggleTop"
    />

    <div class="body">
      <!-- 侧边栏 -->
      <Sidebar
        :folders="folders"
        :tags="allTags"
        :notes="notes"
        :view="view"
        :active-folder="activeFolder"
        :active-tag="activeTag"
        :query="query"
        @new-note="handleCreateNote"
        @search="setQuery"
        @select-view="setView"
        @select-folder="setFolder"
        @select-tag="setTag"
        @add-folder="openSettings"
        @open-settings="showSettings = true"
      />

      <!-- 主区 -->
      <main class="main">
        <ViewControls
          :title="viewTitle"
          :subtitle="`${visibleNotes.length} 条便签`"
          :layout="layout"
          :sort="sort"
          @change-layout="setLayout"
          @change-sort="setSort"
        />

        <div class="content">
          <NotesGrid
            v-if="layout === 'grid' && visibleNotes.length"
            :notes="visibleNotes"
            @open="openNote"
            @pin="handlePinNote"
            @delete="handleDeleteNote"
          />
          <NotesList
            v-else-if="layout === 'list' && visibleNotes.length"
            :notes="visibleNotes"
            @open="openNote"
            @pin="handlePinNote"
            @delete="handleDeleteNote"
          />
          <div v-else class="empty">
            <div class="art"><svg class="ic"><use href="#i-note"/></svg></div>
            <h3>这里还很安静</h3>
            <p>{{ query || activeFolder || activeTag ? '换个筛选条件试试，或新建一条便签' : '新建一条便签，记录此刻的想法' }}</p>
            <button @click="handleCreateNote">＋ 新建便签</button>
          </div>
        </div>
      </main>
    </div>

    <!-- 编辑器弹窗 -->
    <div class="overlay" :class="{ open: !!editingNote }" @click.self="closeEditor">
      <NoteEditor
        v-if="editingNote"
        :note="editingNote"
        :folders="folders"
        @close="closeEditor"
        @save="handleSaveNote"
        @delete="handleDeleteNote"
        @toggle-top="handleToggleTop"
      />
    </div>

    <!-- 设置弹窗 -->
    <div class="overlay" :class="{ open: showSettings }" @click.self="showSettings = false">
      <SettingsPanel
        v-if="showSettings"
        :settings="settings"
        :folders="folders"
        :notes="notes"
        @close="showSettings = false"
        @update-settings="handleUpdateSettings"
        @folders-change="refreshData"
      />
    </div>

    <!-- 删除确认弹窗 -->
    <div class="overlay confirm-overlay" :class="{ open: !!confirmState }" @click.self="cancelConfirm">
      <div v-if="confirmState" class="modal confirm-modal" role="alertdialog" aria-modal="true">
        <div class="confirm-body">
          <div class="confirm-icon"><svg class="ic"><use href="#i-trash"/></svg></div>
          <div class="confirm-text">
            <h3>{{ confirmState.title }}</h3>
            <p>{{ confirmState.message }}</p>
          </div>
        </div>
        <div class="confirm-foot">
          <button class="btn-cancel" ref="confirmCancelBtn" @click="cancelConfirm">取消</button>
          <button class="btn-danger" @click="acceptConfirm">{{ confirmState.confirmText }}</button>
        </div>
      </div>
    </div>

    <!-- Toast -->
    <div class="toast" :class="{ show: toastVisible }">
      <svg class="ic"><use href="#i-check"/></svg><span>{{ toastText }}</span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { isElectron, getElectronAPI, setupWebShortcuts } from './utils/platform'
import * as db from './store/noteStore'
import { excerpt } from './utils/markdown'
import TitleBar from './components/TitleBar.vue'
import Sidebar from './components/Sidebar.vue'
import ViewControls from './components/ViewControls.vue'
import NotesGrid from './components/NotesGrid.vue'
import NotesList from './components/NotesList.vue'
import NoteEditor from './components/NoteEditor.vue'
import SettingsPanel from './components/SettingsPanel.vue'

const isElectronEnv = ref(isElectron())

const notes = ref([])
const folders = ref([])
const allTags = ref([])
const settings = ref({})

const editingNote = ref(null)
const showSettings = ref(false)

// 视图状态（对应原型 state）
const view = ref('all')          // all | pinned | recent
const activeFolder = ref(null)
const activeTag = ref(null)
const query = ref('')
const layout = ref('grid')
const sort = ref('updatedAt')    // updatedAt | createdAt | title
const themeChoice = ref('light') // light | dark | auto

// 主题解析
const systemDark = ref(false)
const effectiveTheme = computed(() => {
  if (themeChoice.value === 'auto') return systemDark.value ? 'dark' : 'light'
  return themeChoice.value
})
watch(effectiveTheme, (t) => {
  document.documentElement.setAttribute('data-theme', t)
}, { immediate: true })

// Toast
const toastVisible = ref(false)
const toastText = ref('')
let toastTimer = null
function toast(msg) {
  toastText.value = msg
  toastVisible.value = true
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastVisible.value = false }, 1800)
}

// 筛选 + 排序（对应原型 visibleNotes）
const visibleNotes = computed(() => {
  let list = notes.value.slice()
  if (view.value === 'pinned') list = list.filter(n => n.pinned)
  else if (view.value === 'recent') {
    const week = Date.now() - 7 * 86400000
    list = list.filter(n => n.updatedAt >= week)
      .sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20)
  }
  if (activeFolder.value) list = list.filter(n => n.folder === activeFolder.value)
  if (activeTag.value) list = list.filter(n => n.tags.includes(activeTag.value))
  if (query.value) {
    const q = query.value.toLowerCase()
    list = list.filter(n =>
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      n.tags.some(t => t.toLowerCase().includes(q))
    )
  }
  list.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    if (sort.value === 'createdAt') return b.createdAt - a.createdAt
    if (sort.value === 'title') return a.title.localeCompare(b.title, 'zh')
    return b.updatedAt - a.updatedAt
  })
  return list
})

const viewTitle = computed(() => {
  if (query.value) return `搜索 “${query.value}”`
  if (activeFolder.value) return activeFolder.value
  if (activeTag.value) return `#${activeTag.value}`
  return { all: '全部便签', pinned: '已置顶', recent: '最近编辑' }[view.value]
})

// 筛选操作
function setQuery(q) { query.value = q }
function setView(v) { view.value = v; activeFolder.value = null; activeTag.value = null }
function setFolder(f) { activeFolder.value = f || null; activeTag.value = null; view.value = 'all' }
function setTag(t) { activeTag.value = t || null; activeFolder.value = null; view.value = 'all' }
function setLayout(l) {
  layout.value = l
  db.saveSettings({ ...settings.value, viewMode: l })
}
function setSort(s) { sort.value = s }

// 便签操作
function openNote(note) { editingNote.value = { ...note, tags: [...(note.tags || [])] } }
function closeEditor() { editingNote.value = null }

async function refreshData() {
  notes.value = await db.getAllNotes()
  folders.value = await db.getFolders()
  allTags.value = await db.getAllTags()
}

async function handleCreateNote() {
  const note = await db.createNote({ folder: activeFolder.value || null })
  await refreshData()
  openNote(note)
}
async function handleSaveNote(updated) {
  await db.updateNote(updated.id, updated)
  await refreshData()
  editingNote.value = null
  toast('已保存')
}
// 删除确认弹窗
const confirmState = ref(null)
const confirmCancelBtn = ref(null)
function askConfirm({ title, message, confirmText = '删除', onConfirm }) {
  confirmState.value = { title, message, confirmText, onConfirm }
  nextTick(() => confirmCancelBtn.value?.focus())
}
function cancelConfirm() { confirmState.value = null }
async function acceptConfirm() {
  const fn = confirmState.value?.onConfirm
  confirmState.value = null
  if (fn) await fn()
}

async function handleDeleteNote(id, draftTitle) {
  const note = notes.value.find(n => n.id === id)
  const title = (draftTitle || note?.title || '').trim() || '未命名便签'
  askConfirm({
    title: '删除这条便签？',
    message: `「${title}」删除后将无法恢复，确定继续吗？`,
    confirmText: '删除',
    onConfirm: async () => {
      await db.deleteNote(id)
      await refreshData()
      editingNote.value = null
      toast('已删除')
    }
  })
}
async function handlePinNote(id) {
  const note = notes.value.find(n => n.id === id)
  if (note) {
    await db.updateNote(id, { pinned: !note.pinned })
    await refreshData()
    toast(note.pinned ? '已取消置顶' : '已置顶')
  }
}
async function handleToggleTop() {
  if (isElectronEnv.value) await getElectronAPI().toggleAlwaysOnTop()
}

// 主题快捷切换
function quickToggleTheme() {
  themeChoice.value = effectiveTheme.value === 'dark' ? 'light' : 'dark'
  toast(themeChoice.value === 'dark' ? '已切换到深色' : '已切换到浅色')
}

// 设置
async function handleUpdateSettings(next) {
  settings.value = next
  await db.saveSettings(next)
  themeChoice.value = next.theme || 'light'
  layout.value = next.viewMode || 'grid'
  toast('设置已保存')
}
function openSettings() { showSettings.value = true }

// 贴边悬停展开
let docked = false, expanded = false
async function onEnter() {
  if (!isElectronEnv.value || !docked) return
  expanded = true
  await getElectronAPI().dockExpand()
}
async function onLeave() {
  if (!isElectronEnv.value || !expanded) return
  expanded = false
  await getElectronAPI().dockCollapse()
}

let removeShortcuts = () => {}
onMounted(async () => {
  await refreshData()
  settings.value = await db.getSettings()

  themeChoice.value = settings.value.theme || 'light'
  layout.value = settings.value.viewMode || 'grid'

  // 系统主题跟随
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  systemDark.value = mq.matches
  mq.addEventListener('change', (e) => { systemDark.value = e.matches })

  if (isElectronEnv.value) {
    const api = getElectronAPI()
    api.onCreateNote(() => handleCreateNote())
    docked = await api.isDocked()
  }

  document.addEventListener('mouseenter', onEnter)
  document.addEventListener('mouseleave', onLeave)

  // Web/PWA 快捷键（Electron 端由主进程全局快捷键处理）
  // 注意：Escape 统一由下方 onGlobalKeydown 处理，避免关闭确认弹窗时连带关闭编辑器
  setupWebShortcuts({
    onCreateNote: () => handleCreateNote()
  })

  // Escape 关闭弹窗（两端通用）；Ctrl+S 由编辑器内部处理
  document.addEventListener('keydown', onGlobalKeydown)
})
function closeTopOverlay() {
  if (confirmState.value) { cancelConfirm(); return }
  if (editingNote.value) closeEditor()
  else if (showSettings.value) showSettings.value = false
}
function onGlobalKeydown(e) {
  if (e.key === 'Escape') closeTopOverlay()
}
onUnmounted(() => {
  document.removeEventListener('mouseenter', onEnter)
  document.removeEventListener('mouseleave', onLeave)
  document.removeEventListener('keydown', onGlobalKeydown)
  removeShortcuts?.()
  clearTimeout(toastTimer)
})
</script>
