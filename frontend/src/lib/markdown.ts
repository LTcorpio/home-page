// 轻量 Markdown 渲染：只处理更新日志用到的语法（标题 / 列表 / 引用 / 分隔线 /
// 代码块 / 粗体 / 行内代码 / 链接）。所有文本先转义，原始 HTML 一律不执行。

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

function inline(text: string): string {
  let out = escapeHtml(text)
  // 链接：只放行 http(s)、站内绝对路径与锚点，杜绝 javascript: 等伪协议
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_all, label: string, rawURL: string) => {
    const url = rawURL.replace(/&amp;/g, '&')
    if (!/^(https?:\/\/|\/|#)/i.test(url)) return label
    return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
  })
  out = out.replace(/`([^`]+)`/g, (_all, code: string) => `<code>${code}</code>`)
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  return out
}

// 更新日志条目前的分类标签：只认白名单，避免把普通方括号文本渲染成徽标
const CHANGE_TAGS: Record<string, string> = {
  新增: 'add',
  优化: 'improve',
  修复: 'fix',
  移除: 'remove',
  调整: 'change',
}

function listItem(text: string): string {
  const m = /^\[([^\]]{1,6})\]\s*/.exec(text)
  const kind = m && CHANGE_TAGS[m[1]]
  if (!m || !kind) return `<li>${inline(text)}</li>`
  return `<li><span class="md-tag md-tag--${kind}">${escapeHtml(m[1])}</span>${inline(text.slice(m[0].length))}</li>`
}

function isBlockStart(line: string): boolean {
  const s = line.trim()
  return (
    /^#{1,6}\s/.test(s) ||
    /^[-*+]\s/.test(s) ||
    /^\d+[.)]\s/.test(s) ||
    /^>\s?/.test(s) ||
    /^```/.test(s) ||
    /^(---+|\*\*\*+|___+)$/.test(s)
  )
}

export function renderMarkdown(md: string): string {
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  const html: string[] = []
  let list: 'ul' | 'ol' | null = null
  let i = 0

  const closeList = () => {
    if (list) {
      html.push(`</${list}>`)
      list = null
    }
  }

  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      closeList()
      i += 1
      continue
    }

    if (/^```/.test(line.trim())) {
      closeList()
      const code: string[] = []
      i += 1
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        code.push(lines[i])
        i += 1
      }
      i += 1 // 跳过结束围栏（缺失时到文件末尾，i 越界无妨）
      html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
      continue
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      closeList()
      const level = heading[1].length
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`)
      i += 1
      continue
    }

    if (/^(---+|\*\*\*+|___+)$/.test(line.trim())) {
      closeList()
      html.push('<hr />')
      i += 1
      continue
    }

    const ul = /^\s*[-*+]\s+(.*)$/.exec(line)
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    if (ul || ol) {
      const type = ul ? 'ul' : 'ol'
      if (list !== type) {
        closeList()
        html.push(`<${type}>`)
        list = type
      }
      html.push(listItem((ul || ol)![1]))
      i += 1
      continue
    }

    const quote = /^>\s?(.*)$/.exec(line)
    if (quote) {
      closeList()
      html.push(`<blockquote>${inline(quote[1])}</blockquote>`)
      i += 1
      continue
    }

    closeList()
    const para = [line.trim()]
    i += 1
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      para.push(lines[i].trim())
      i += 1
    }
    html.push(`<p>${inline(para.join(' '))}</p>`)
  }

  closeList()
  return html.join('')
}
