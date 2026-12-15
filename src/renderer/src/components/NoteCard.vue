<template>
  <article
    class="card"
    :class="{ pinned: note.pinned }"
    :style="{ '--skin': skin, animationDelay: delay }"
    @click="$emit('open', note)"
  >
    <span class="pin-badge"><svg class="ic"><use href="#i-star"/></svg></span>
    <h3>{{ note.title }}</h3>
    <div v-if="todo.total" class="todo-line">
      <svg class="ic" style="width:13px"><use href="#i-check"/></svg>
      {{ todo.done }}/{{ todo.total }}
      <span class="bar"><i :style="{ width: percent + '%' }"></i></span>
    </div>
    <div class="excerpt">{{ preview }}</div>
    <div v-if="note.tags.length" class="tags">
      <span v-for="t in note.tags" :key="t" class="tag">#{{ t }}</span>
    </div>
    <div class="meta">
      <span class="folder">
        <template v-if="note.folder"><svg class="ic"><use href="#i-folder"/></svg>{{ note.folder }}</template>
      </span>
      <span class="time">{{ time }}</span>
    </div>
    <div class="hover-actions">
      <button :class="{ on: note.pinned }" @click.stop="$emit('pin', note.id)" title="置顶">
        <svg class="ic"><use href="#i-star"/></svg>
      </button>
      <button @click.stop="$emit('open', note)" title="编辑">
        <svg class="ic"><use href="#i-edit"/></svg>
      </button>
      <button class="del" @click.stop="$emit('delete', note.id)" title="删除">
        <svg class="ic"><use href="#i-trash"/></svg>
      </button>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { skinColor } from '../utils/constants'
import { excerpt, todoProgress, timeAgo } from '../utils/markdown'

const props = defineProps({ note: Object, index: { type: Number, default: 0 } })
defineEmits(['open', 'pin', 'delete'])

const skin = computed(() => skinColor(props.note.skin))
const preview = computed(() => excerpt(props.note.content))
const todo = computed(() => todoProgress(props.note.content))
const percent = computed(() => todo.value.total ? Math.round(todo.value.done / todo.value.total * 100) : 0)
const time = computed(() => timeAgo(props.note.updatedAt))
const delay = computed(() => `${props.index * 18}ms`)
</script>
