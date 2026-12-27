import { createContentLoader } from 'vitepress'
import { noteIndex } from './modules.js'

/* 首页只带上当前稿的标题和锚点，正文留在各组的页面。 */
export default createContentLoader('insights/*.md', {
  transform: (pages) => Object.fromEntries(
    pages.map(({ url, frontmatter }) => [url.replace(/\.html$/, ''), noteIndex(frontmatter.notes)]),
  ),
})
