import { createContentLoader } from 'vitepress'
import { MODULES, noteIndex } from './modules.js'

/* 首页只加载条数和选文标题。被选的条目归入旧稿时，回退到第一条。 */
export default createContentLoader('insights/*.md', {
  transform: (pages) => Object.fromEntries(
    pages.map(({ url, frontmatter }) => {
      const link = url.replace(/\.html$/, '')
      const pick = MODULES.find((m) => m.link === link)?.pick
      const notes = noteIndex(frontmatter.notes)
      return [link, { count: notes.length, first: notes.find((n) => n.id === pick) ?? notes[0] }]
    }),
  ),
})
