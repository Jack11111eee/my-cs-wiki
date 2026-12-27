import { cpSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vitepress'

/* 心得页的内容存在 frontmatter 的 notes 列表里（便于 Sveltia CMS 逐条编辑）。
   这里在构建时把每条还原成一节：短标题 + 正文。标了 old 的条目折叠在上一条下面。
   正文按 Markdown 解析；为了让后台里随手敲的换行也成段，单个换行会当成分段处理。 */
type Note = { title: string; body: string; id?: string; old?: boolean }

function toMarkdown(body: string) {
  const lines = String(body).split('\n')
  let fence = false
  return lines
    .map((line, i) => {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence
      const next = lines[i + 1] ?? ''
      const plain = !fence && line.trim() && next.trim() && !/^(\s|[-*+>|]|\d+[.)]\s|```|~~~)/.test(next)
      return plain ? line + '\n' : line
    })
    .join('\n')
}

function insightsNotesPlugin(md: any) {
  const esc = md.utils.escapeHtml

  md.core.ruler.push('insights-notes', (state: any) => {
    const notes: Note[] | undefined = state.env?.frontmatter?.notes
    if (!Array.isArray(notes) || state.env.__insightsRendered) return

    state.env.links ??= [] // 共用同一个数组，站内死链检查才看得到这里的链接
    const body = (n: Note) =>
      md
        .render(toMarkdown(n.body), { ...state.env, __insightsRendered: true })
        .replace(/<p>([a-z])\. ?/g, '<p class="li"><b>$1.</b>') // 「a. b. c.」式的分条

    let html = ''
    notes.forEach((n, i) => {
      if (n.old) return
      const old: Note[] = []
      for (let k = i + 1; notes[k]?.old; k++) old.push(notes[k])
      const folded = old
        .map((o) => `<details><summary>${esc(o.title)}</summary><div>${body(o)}</div></details>`)
        .join('')
      html +=
        `<section class="note" id="${esc(n.id || `n${i + 1}`)}" v-pre>` +
        `<div class="note-heading"><button class="permalink" type="button" data-copy="link" aria-label="复制「${esc(n.title)}」的链接">` +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.8M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.8"/></svg>' +
        `<span aria-live="polite">复制链接</span></button><h2 tabindex="-1">${esc(n.title)}</h2></div>${body(n)}` +
        `${folded && `<div class="old"><div class="old-label">历史版本<span>${old.length} 条</span></div>${folded}</div>`}</section>\n`
    })

    const token = new state.Token('html_block', '', 0)
    token.content = html
    state.tokens = [token]
  })

  // ```prompt 代码块：可以一键复制的提示词
  const fence = md.renderer.rules.fence
  md.renderer.rules.fence = (tokens: any[], i: number, ...rest: any[]) => {
    if (tokens[i].info.trim() !== 'prompt') return fence(tokens, i, ...rest)
    return '<div class="prompt"><div class="prompt-head"><span>提示词</span>' +
      '<button type="button" data-copy="prompt"><span aria-live="polite">复制提示词</span></button></div>' +
      `<p class="prompt-body">${esc(tokens[i].content.trim())}</p></div>\n`
  }
}

export default defineConfig({
  lang: 'zh-CN',
  title: '比特碎金笺',
  description: '我的计算机经验总结',
  base: '/',
  appearance: false, // 明暗由主题自己管：默认关灯，右侧栏里可以开

  head: [
    ['link', { rel: 'icon', href: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Crect x=%223%22 y=%227%22 width=%2226%22 height=%2219%22 rx=%224%22 fill=%22%23fea800%22/%3E%3C/svg%3E' }],
    ['link', { rel: 'preload', href: '/fonts/serif.woff2', as: 'font', type: 'font/woff2', crossorigin: '' }],
    ['link', { rel: 'preload', href: '/fonts/sans.woff2', as: 'font', type: 'font/woff2', crossorigin: '' }],
    // 首页首屏先用影片同机位的海报。站内回跳、历史恢复和阅读偏好都不下载影片。
    ['script', {}, `(function (root) {
      const c = root.classList
      c.add('js', 'dark')
      addEventListener('error', e => {
        if (e.target.tagName === 'SCRIPT') c.remove('js')
      }, true)
      try { if (localStorage.getItem('wiki-light') === 'on') c.remove('dark') } catch {}
      // 首屏先看 HTML 本身的传输。冷启动可能让首字节变迟，浏览器的网速估计也可能过时。
      const net = navigator.connection
      const nav = performance.getEntriesByType('navigation')[0]
      const fast = nav?.responseEnd > 0 && nav.encodedBodySize > 1000 * Math.max(1, nav.responseEnd - nav.responseStart)
      const slow = net?.downlink > 0 && net.downlink < 9 && nav && nav.responseStart - nav.requestStart >= 20
      const compact = net?.saveData || (!fast && (slow || ['slow-2g', '2g', '3g'].includes(net?.effectiveType)))
      if (compact) root.dataset.compactIntro = ''
      if (!['/', '/index.html'].includes(location.pathname) || location.hash ||
          matchMedia('(prefers-reduced-motion: reduce)').matches || net?.saveData ||
          nav?.type === 'back_forward' ||
          !window.HTMLDialogElement) return
      const sun = new URLSearchParams(location.search).get('intro') === 'night' ? 'night' : 'day'
      const shape = matchMedia('(min-aspect-ratio: 5/4)').matches ? 'wide' : 'tall'
      root.dataset.intro = sun
      const base = compact ? '/prologue/compact/' : '/prologue/'
      root.style.setProperty('--alpine-poster', 'url(' + base + shape + '/' + sun + '/poster.webp)')
      setTimeout(() => { delete root.dataset.intro }, 8000)
    })(document.documentElement)`],
  ],

  // 默认关灯：没有脚本时也是
  transformHtml: (code) => code.replace('<html ', '<html class="dark" '),

  transformPageData(page) {
    if (page.relativePath === 'index.md') page.titleTemplate = false
    const notes = page.frontmatter.notes
    if (Array.isArray(notes)) page.description = `${page.title}：${notes.filter((n: Note) => !n.old).map((n: Note) => n.title).join('、')}`
  },

  // 完整的思源字库（切成一百来片，浏览器只下载用得到的那几片），原样放进产物
  buildEnd({ root, outDir }) {
    for (const f of ['serif', 'sans']) {
      const from = join(root, `../node_modules/@fontsource-variable/noto-${f}-sc`)
      for (const x of ['index.css', 'files', 'LICENSE']) cpSync(join(from, x), join(outDir, 'fonts/rest', f, x), { recursive: true })
    }
  },

  markdown: {
    config: (md) => {
      md.use(insightsNotesPlugin)
    },
  },

  vite: {
    ssr: { noExternal: ['gsap', 'lenis'] },
  },
})
