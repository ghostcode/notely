<template>
  <div class="modal editor">
    <!-- 顶部 -->
    <div class="ed-head">
      <div class="skins">
        <button
          v-for="s in skins" :key="s.id"
          class="skin-dot" :class="{ active: draft.skin === s.id }"
          :style="{ background: s.color }" :title="s.label"
          @click="draft.skin = s.id"
        ></button>
      </div>
      <div class="font-ctrl">
        <button @click="setFont(fontSize - 1)" title="缩小字号">A−</button>
        <span>{{ fontSize }}</span>
        <button @click="setFont(fontSize + 1)" title="放大字号">A＋</button>
      </div>
      <div class="spacer"></div>
      <div class="ed-actions">
        <button class="pin-window" :class="{ on: winTop }" @click="toggleWinTop" title="置顶窗口">
          <svg class="ic"><use href="#i-pin"/></svg>
        </button>
        <button class="del" @click="remove" title="删除">
          <svg class="ic"><use href="#i-trash"/></svg>
        </button>
        <button class="x" @click="close" title="关闭">
          <svg class="ic"><use href="#i-x"/></svg>
        </button>
      </div>
    </div>

    <!-- 主体 -->
    <div class="ed-body" id="fontScope" :style="{ fontSize: fontSize + 'px' }">
      <input
        ref="titleInput"
        v-model="draft.title"
        class="ed-title" placeholder="标题..."
        @focus="onTitleFocus" @mousedown="onTitleMousedown"
      />
      <div class="ed-meta">
        <div class="tags-box">
          <span v-for="t in draft.tags" :key="t" class="tag-chip">
            #{{ t }}
            <button @click="removeTag(t)"><svg class="ic" style="width:10px;height:10px"><use href="#i-x"/></svg></button>
          </span>
          <input
            v-model="newTag" class="tag-add" placeholder="+ 添加标签"
            @keydown.enter="addTag"
          />
        </div>
        <select v-model="draft.folder" class="folder-sel">
          <option value="">无文件夹</option>
          <option v-for="f in folders" :key="f" :value="f">{{ f }}</option>
        </select>
      </div>

      <div class="mode-bar">
        <div class="mode-seg">
          <button v-for="m in modes" :key="m.value" :class="{ active: mode === m.value }" @click="setMode(m.value)">{{ m.label }}</button>
        </div>
        <span v-if="mode === 'split'" class="live-hint"><i></i>实时预览</span>
      </div>

      <div class="workspace">
        <div v-if="mode !== 'preview'" class="edit-pane">
          <textarea
            ref="textarea"
            v-model="draft.content"
            placeholder="支持 Markdown，例如：&#10;# 标题&#10;- [ ] 待办事项&#10;**加粗文字**"
          ></textarea>
          <div class="ed-toolbar">
            <button v-for="b in toolbar" :key="b.label" :title="b.title" @click="insert(b)">{{ b.label }}</button>
          </div>
        </div>
        <div v-if="mode !== 'edit'" class="preview-pane md" v-html="html" @click="onPreviewClick"></div>
      </div>
    </div>

    <!-- 底部操作栏 -->
    <div class="ed-foot">
      <span class="ed-foot-hint">编辑后点击保存 · Ctrl+S</span>
      <button class="save" @click="save">
        <svg class="ic" style="width:14px"><use href="#i-check"/></svg>保存
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { SKINS, DEFAULT_TITLE } from '../utils/constants'
import { renderMarkdown, toggleTodoInMarkdown } from '../utils/markdown'
import { getElectronAPI } from '../utils/platform'

const props = defineProps({ note: Object, folders: Array })
const emit = defineEmits(['close', 'save', 'delete', 'toggle-top'])

const draft = ref({ ...props.note, tags: [...(props.note.tags || [])] })
const fontSize = ref(props.note.fontSize || 16)
const newTag = ref('')
const mode = ref('split')
const winTop = ref(false)
const textarea = ref(null)
const titleInput = ref(null)

const skins = SKINS
const modes = [
  { value: 'edit', label: '✏️ 编辑' },
  { value: 'split', label: '▦ 分栏' },
  { value: 'preview', label: '👁️ 预览' }
]
const toolbar = [
  { label: 'B', title: '加粗', wrap: ['**', '**'] },
  { label: 'I', title: '斜体', wrap: ['*', '*'] },
  { label: 'H', title: '标题', prefix: '# ' },
  { label: '☰', title: '列表', prefix: '- ' },
  { label: '☑', title: '待办', prefix: '- [ ] ' },
  { label: '❝', title: '引用', prefix: '> ' },
  { label: '―', title: '分割线', prefix: '---' }
]

// 实时渲染
const html = computed(() => renderMarkdown(draft.value.content))

function setFont(v) { fontSize.value = Math.max(12, Math.min(34, v)) }
function setMode(m) {
  mode.value = m
  if (m !== 'preview') nextTick(() => textarea.value?.focus())
}

// 标题默认名时全选
function onTitleFocus(e) {
  if (draft.value.title === DEFAULT_TITLE) setTimeout(() => e.target.select(), 0)
}
function onTitleMousedown(e) {
  if (e.target.value === DEFAULT_TITLE) {
    e.preventDefault()
    e.target.focus()
    e.target.select()
  }
}

function addTag() {
  const t = newTag.value.trim()
  if (t && !draft.value.tags.includes(t)) draft.value.tags.push(t)
  newTag.value = ''
}
function removeTag(t) { draft.value.tags = draft.value.tags.filter(x => x !== t) }

// 工具栏插入
function insert(b) {
  const el = textarea.value
  if (!el) return
  const s = el.selectionStart, e = el.selectionEnd
  if (b.wrap) {
    const [a, z] = b.wrap
    const sel = draft.value.content.slice(s, e)
    draft.value.content = draft.value.content.slice(0, s) + a + sel + z + draft.value.content.slice(e)
    requestAnimationFrame(() => {
      el.selectionStart = s + a.length
      el.selectionEnd = s + a.length + sel.length
      el.focus()
    })
  } else if (b.prefix) {
    const p = b.prefix
    draft.value.content = draft.value.content.slice(0, s) + p + draft.value.content.slice(s)
    requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = s + p.length; el.focus() })
  }
}

// 预览区 Todo 反向同步
function onPreviewClick(e) {
  const cb = e.target.closest('input[data-todo]')
  if (!cb) return
  const idx = Number(cb.dataset.todo)
  draft.value.content = toggleTodoInMarkdown(draft.value.content, idx)
}

// 置顶窗口
async function toggleWinTop() {
  if (window.electronAPI) {
    winTop.value = await getElectronAPI().toggleAlwaysOnTop()
  } else {
    winTop.value = !winTop.value
  }
  emit('toggle-top')
}

function save() {
  draft.value.fontSize = fontSize.value
  emit('save', { ...draft.value, tags: [...draft.value.tags] })
}
function remove() {
  // 确认弹窗由父级统一处理（overlay 层级需高于编辑器）；带上草稿标题用于确认文案
  emit('delete', draft.value.id, draft.value.title)
}
function close() { emit('close') }

// Ctrl+S 保存
function onKeydown(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    e.stopPropagation()
    save()
  }
}
onMounted(() => {
  document.addEventListener('keydown', onKeydown, true)
  nextTick(() => {
    textarea.value?.focus()
    if (draft.value.title === DEFAULT_TITLE) {
      titleInput.value?.focus()
      titleInput.value?.select()
    }
  })
})
onUnmounted(() => document.removeEventListener('keydown', onKeydown, true))
</script>
