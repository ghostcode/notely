<template>
  <div class="modal" style="width:min(520px,100%)">
    <div class="ed-head" style="justify-content:space-between">
      <b style="font-size:15px">设置</b>
      <button class="tb-btn" @click="close" title="关闭">
        <svg class="ic"><use href="#i-x"/></svg>
      </button>
    </div>

    <div class="set-body">
      <!-- 外观模式 -->
      <div class="set-sec">
        <label>外观模式</label>
        <div class="opt-row">
          <button v-for="o in themes" :key="o.value" class="opt" :class="{ active: local.theme === o.value }" @click="local.theme = o.value">{{ o.label }}</button>
        </div>
      </div>

      <!-- 默认视图 -->
      <div class="set-sec">
        <label>默认视图</label>
        <div class="opt-row">
          <button class="opt" :class="{ active: local.viewMode === 'grid' }" @click="local.viewMode = 'grid'">▦ 网格</button>
          <button class="opt" :class="{ active: local.viewMode === 'list' }" @click="local.viewMode = 'list'">☰ 列表</button>
        </div>
      </div>

      <!-- 文件夹管理 -->
      <div class="set-sec">
        <label>文件夹管理</label>
        <div class="folder-manage">
          <span v-for="f in folders" :key="f" class="folder-pill">
            {{ f }}
            <button @click="removeFolder(f)" title="删除"><svg class="ic" style="width:11px;height:11px"><use href="#i-x"/></svg></button>
          </span>
          <span v-if="!folders.length" style="font-size:12px;color:var(--text-3)">暂无文件夹</span>
        </div>
        <div class="folder-add">
          <input v-model="newFolder" placeholder="输入新文件夹名称..." @keydown.enter="addFolder" />
          <button @click="addFolder">添加</button>
        </div>
      </div>

      <!-- 桌面增强 / PWA 降级提示 -->
      <div v-if="isElectronEnv" class="set-sec">
        <label>桌面增强</label>
        <div class="switch-row">
          <span>开机自动运行</span>
          <button class="switch" :class="{ on: local.autoLaunch }" @click="toggleLaunch">{{ local.autoLaunch ? '已开启' : '已关闭' }}</button>
        </div>
        <div class="switch-row">
          <span>全局快捷键 (Ctrl+Alt+N)</span>
          <button class="switch" :class="{ on: local.globalShortcut }" @click="local.globalShortcut = !local.globalShortcut">{{ local.globalShortcut ? '已开启' : '已关闭' }}</button>
        </div>
        <p class="set-note" style="margin-top:8px">图钉可置顶窗口 · 拖到屏幕边缘自动收起 · 关闭按钮最小化到托盘</p>
      </div>
      <div v-else class="set-note">
        <b>提示：</b>当前为 Web / PWA 模式，桌面专属能力（全局快捷键、托盘、窗口置顶、贴边隐藏、开机自启）在正式客户端中可用。Web 端快捷键：Ctrl+N 新建 · Esc 关闭弹窗。
      </div>
    </div>

    <div class="set-foot"><button class="save" @click="save">保存设置</button></div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { isElectron, getElectronAPI } from '../utils/platform'
import * as db from '../store/noteStore'

const props = defineProps({ settings: Object, folders: Array, notes: Array })
const emit = defineEmits(['close', 'update-settings', 'folders-change'])

const isElectronEnv = isElectron()
const local = ref({ ...props.settings })
const newFolder = ref('')

const themes = [
  { value: 'light', label: '☀️ 浅色' },
  { value: 'dark', label: '🌙 深色' },
  { value: 'auto', label: '🔄 跟随系统' }
]

async function toggleLaunch() {
  local.value.autoLaunch = !local.value.autoLaunch
  if (isElectronEnv) await getElectronAPI().setAutoLaunch(local.value.autoLaunch)
}
async function addFolder() {
  const v = newFolder.value.trim()
  if (!v) return
  if (!props.folders.includes(v)) {
    await db.addFolder(v)
    newFolder.value = ''
    emit('folders-change')
  } else {
    newFolder.value = ''
  }
}
async function removeFolder(f) {
  await db.removeFolder(f)
  emit('folders-change')
}
async function save() {
  await db.saveSettings(local.value)
  emit('update-settings', local.value)
  close()
}
function close() { emit('close') }
</script>
