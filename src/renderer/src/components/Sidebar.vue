<template>
  <aside class="sidebar">
    <div class="brand">
      <div class="logo"><svg class="ic"><use href="#i-note"/></svg></div>
      <div><b>Notely</b><small>轻记 · 想到就记</small></div>
    </div>

    <button class="btn-new" @click="$emit('new-note')">
      <svg class="ic"><use href="#i-plus"/></svg><span>新建便签</span>
    </button>

    <div class="search" :class="{ has: !!query }">
      <svg class="ic"><use href="#i-search"/></svg>
      <input :value="query" @input="$emit('search', $event.target.value)" placeholder="搜索便签..." autocomplete="off" />
      <button class="clear" @click="$emit('search', '')" title="清除">
        <svg class="ic" style="width:12px;height:12px"><use href="#i-x"/></svg>
      </button>
    </div>

    <nav class="nav">
      <button class="nav-item" :class="{ active: view === 'all' && !activeFolder && !activeTag }" @click="$emit('select-view', 'all')">
        <svg class="ic"><use href="#i-doc"/></svg><span>全部便签</span><span class="count">{{ counts.all }}</span>
      </button>
      <button class="nav-item" :class="{ active: view === 'pinned' }" @click="$emit('select-view', 'pinned')">
        <svg class="ic"><use href="#i-star"/></svg><span>已置顶</span><span class="count">{{ counts.pinned }}</span>
      </button>
      <button class="nav-item" :class="{ active: view === 'recent' }" @click="$emit('select-view', 'recent')">
        <svg class="ic"><use href="#i-clock"/></svg><span>最近编辑</span><span class="count">{{ counts.recent }}</span>
      </button>
    </nav>

    <div class="side-section">
      <div class="side-label"><span>文件夹</span><button @click="$emit('add-folder')" title="新建文件夹"><svg class="ic"><use href="#i-plus"/></svg></button></div>
      <div>
        <button class="chip-row" :class="{ active: !activeFolder }" @click="$emit('select-folder', '')">
          <span class="dot" style="background:var(--text-3)"></span><span>全部</span>
        </button>
        <button
          v-for="(f, i) in folders" :key="f"
          class="chip-row" :class="{ active: activeFolder === f }"
          @click="$emit('select-folder', f)"
        >
          <span class="dot" :style="{ background: folderColor(i) }"></span>
          <span>{{ f }}</span><span class="count">{{ folderCount(f) }}</span>
        </button>
      </div>
    </div>

    <div class="side-section">
      <div class="side-label"><span>标签</span></div>
      <div>
        <button class="chip-row" :class="{ active: !activeTag }" @click="$emit('select-tag', '')">
          <span class="hash">#</span><span>全部标签</span>
        </button>
        <button
          v-for="t in tags" :key="t"
          class="chip-row" :class="{ active: activeTag === t }"
          @click="$emit('select-tag', t)"
        >
          <span class="hash">#</span><span>{{ t }}</span><span class="count">{{ tagCount(t) }}</span>
        </button>
      </div>
    </div>

    <div class="sidebar-foot">
      <button class="nav-item" @click="$emit('open-settings')">
        <svg class="ic"><use href="#i-settings"/></svg><span>设置</span>
      </button>
    </div>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { SKINS, skinColor } from '../utils/constants'

const props = defineProps({
  folders: Array, tags: Array, notes: Array,
  view: String, activeFolder: String, activeTag: String, query: String
})
defineEmits(['new-note', 'search', 'select-view', 'select-folder', 'select-tag', 'add-folder', 'open-settings'])

const counts = computed(() => {
  const week = Date.now() - 7 * 86400000
  return {
    all: props.notes.length,
    pinned: props.notes.filter(n => n.pinned).length,
    recent: props.notes.filter(n => n.updatedAt >= week).length
  }
})
function folderColor(i) { return skinColor(SKINS[i % SKINS.length].id) }
function folderCount(f) { return props.notes.filter(n => n.folder === f).length }
function tagCount(t) { return props.notes.filter(n => n.tags.includes(t)).length }
</script>
