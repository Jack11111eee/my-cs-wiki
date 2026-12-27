/* 首页、侧栏和「接着看」共用这个顺序。 */
export const MODULES = [
  { name: '下载数据', link: '/insights/data' },
  { name: '做研究', link: '/insights/research' },
  { name: '做项目', link: '/insights/project' },
  { name: '用好 Agent', link: '/insights/agent' },
  { name: '动态', desc: 'GitHub 贡献记录', link: '/activity' },
]

// 顺序号与 Markdown 渲染时一致，旧稿跳过但不改变后续条目的锚点。
export function noteIndex(notes = []) {
  return notes.flatMap((n, i) => n.old ? [] : [{ title: n.title, id: n.id || `n${i + 1}` }])
}
