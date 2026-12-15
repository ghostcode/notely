import DOMPurify from 'dompurify'

// 轻量 Markdown 渲染：与原原型一致，支持 Todo 反向同步（data-todo 索引）
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function inline(text) {
  let s = esc(text)
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>')
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>')
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
  return s
}

function renderRaw(src) {
  if (!src || !src.trim()) return '<p style="color:var(--text-3)">开始输入，预览会实时显示在这里…</p>'
  const lines = src.replace(/\r/g, '').split('\n')
  const out = []
  let i = 0, todoIndex = 0
  let listType = null
  const closeList = () => { if (listType) { out.push(`</${listType}>`); listType = null } }

  while (i < lines.length) {
    const raw = lines[i]
    const line = raw.trimEnd()

    if (/^```/.test(line)) {
      closeList()
      const code = []
      i++
      while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++ }
      i++
      out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>')
      continue
    }
    if (/^---+\s*$/.test(line)) { closeList(); out.push('<hr>'); i++; continue }
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    if (h) { closeList(); const lv = h[1].length; out.push(`<h${lv}>${inline(h[2])}</h${lv}>`); i++; continue }
    if (/^>\s?/.test(line)) { closeList(); out.push(`<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`); i++; continue }

    const todo = line.match(/^[-*]\s+\[([ xX])\]\s+(.*)$/)
    if (todo) {
      if (listType !== 'ul') { closeList(); out.push('<ul>'); listType = 'ul' }
      const done = todo[1].toLowerCase() === 'x'
      const idx = todoIndex++
      out.push(`<li class="todo ${done ? 'done' : ''}"><input type="checkbox" data-todo="${idx}" ${done ? 'checked' : ''}><span>${inline(todo[2])}</span></li>`)
      i++; continue
    }
    const ul = line.match(/^[-*]\s+(.*)$/)
    if (ul) {
      if (listType !== 'ul') { closeList(); out.push('<ul>'); listType = 'ul' }
      out.push(`<li>${inline(ul[1])}</li>`); i++; continue
    }
    const ol = line.match(/^\d+\.\s+(.*)$/)
    if (ol) {
      if (listType !== 'ol') { closeList(); out.push('<ol>'); listType = 'ol' }
      out.push(`<li>${inline(ol[1])}</li>`); i++; continue
    }
    if (line === '') { closeList(); i++; continue }
    closeList()
    out.push(`<p>${inline(line)}</p>`)
    i++
  }
  closeList()
  return out.join('')
}

export function renderMarkdown(text) {
  return DOMPurify.sanitize(renderRaw(text), {
    ADD_ATTR: ['data-todo', 'checked', 'target', 'rel'],
    ADD_TAGS: ['input']
  })
}

// 摘要：把 markdown 转成纯文本预览
export function excerpt(src) {
  return (src || '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^[-*]\s+|^\d+\.\s+|^>\s?/gm, '')
    .replace(/[*`_~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/```/g, '')
    .split('\n').filter(Boolean).join(' · ')
    .trim() || '暂无内容，点击开始编辑…'
}

// Todo 进度
export function todoProgress(src) {
  const all = (src || '').match(/^[-*]\s+\[[ xX]\]/gm) || []
  const done = (src || '').match(/^[-*]\s+\[([xX])\]/gm) || []
  return { total: all.length, done: done.length }
}

// 切换预览区第 index 个 todo 的完成状态，返回新的 markdown
export function toggleTodoInMarkdown(text, index) {
  let i = -1
  return text.split('\n').map(line => {
    const match = line.match(/^(\s*[-*]\s+)\[([ xX])\](\s+)(.*)$/)
    if (!match) return line
    i++
    if (i !== index) return line
    const done = match[2].toLowerCase() === 'x'
    return `${match[1]}[${done ? ' ' : 'x'}]${match[3]}${match[4]}`
  }).join('\n')
}

// 相对时间
export function timeAgo(ts) {
  const d = Date.now() - ts, m = Math.floor(d / 60000), h = Math.floor(m / 60), day = Math.floor(h / 24)
  if (m < 1) return '刚刚'
  if (m < 60) return m + ' 分钟前'
  if (h < 24) return h + ' 小时前'
  if (day < 7) return day + ' 天前'
  return new Date(ts).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}
