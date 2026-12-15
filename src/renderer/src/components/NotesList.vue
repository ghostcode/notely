<template>
  <div>
    <div class="list-head">
      <span></span><span></span><span>标题</span><span>标签</span><span>修改时间</span><span></span>
    </div>
    <div class="list">
      <div
        v-for="(note, i) in notes" :key="note.id"
        class="row" :style="{ animationDelay: i * 18 + 'ms' }"
        @click="$emit('open', note)"
      >
        <span class="r-pin">
          <svg v-if="note.pinned" class="ic"><use href="#i-star"/></svg>
        </span>
        <span class="r-dot" :style="{ background: skin(note.skin) }"></span>
        <span class="r-title">{{ note.title }}</span>
        <span class="r-tags">
          <span v-for="t in note.tags" :key="t" class="r-tag">#{{ t }}</span>
        </span>
        <span class="r-time">{{ time(note.updatedAt) }}</span>
        <span class="r-actions">
          <button :class="{ on: note.pinned }" @click.stop="$emit('pin', note.id)" title="置顶">
            <svg class="ic"><use href="#i-star"/></svg>
          </button>
          <button class="del" @click.stop="$emit('delete', note.id)" title="删除">
            <svg class="ic"><use href="#i-trash"/></svg>
          </button>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { skinColor } from '../utils/constants'
import { timeAgo } from '../utils/markdown'
defineProps({ notes: Array })
defineEmits(['open', 'pin', 'delete'])
const skin = id => skinColor(id)
const time = ts => timeAgo(ts)
</script>
