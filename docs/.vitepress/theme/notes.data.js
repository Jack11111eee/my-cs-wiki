import { createContentLoader } from 'vitepress'

/* 构建时数出每个模块有几条心得（折叠起来的旧版不算） */
export default createContentLoader('insights/*.md', {
  transform: (pages) => Object.fromEntries(
    pages.map(({ url, frontmatter }) => [url.replace(/\.html$/, ''), (frontmatter.notes ?? []).filter((n) => !n.old).length]),
  ),
})
