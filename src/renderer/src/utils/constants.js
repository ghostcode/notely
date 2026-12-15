export const SKINS = [
  { id: 'blue', color: '#5B9BFF', label: '天空蓝' },
  { id: 'yellow', color: '#F5CE7E', label: '暖黄' },
  { id: 'pink', color: '#F2A7B8', label: '粉红' },
  { id: 'green', color: '#7FD0A4', label: '清新绿' },
  { id: 'purple', color: '#B9A3E8', label: '梦幻紫' },
  { id: 'orange', color: '#F0AE78', label: '活力橙' },
  { id: 'mint', color: '#7CCFB9', label: '薄荷绿' },
  { id: 'lavender', color: '#A7B4E5', label: '薰衣草' }
]

export const DEFAULT_TITLE = '新便签'

export function skinColor(id) {
  return (SKINS.find(s => s.id === id) || SKINS[0]).color
}
