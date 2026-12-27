/* 首页、侧栏和「接着看」共用这个顺序。pick 只指向原有条目，不抄写心得标题。 */
export const MODULES = [
  { name: '下载数据', link: '/insights/data', pick: 'first' },
  { name: '做研究', link: '/insights/research', pick: 'field' },
  { name: '做项目', link: '/insights/project', pick: 'strong-cheap' },
  { name: '用好 Agent', link: '/insights/agent', pick: 'prompt' },
  { name: '动态', desc: 'GitHub 贡献记录', link: '/activity' },
]

// 顺序号与 Markdown 渲染时一致，旧稿跳过但不改变后续条目的锚点。
export function noteIndex(notes = []) {
  return notes.flatMap((n, i) => n.old ? [] : [{ title: n.title, id: n.id || `n${i + 1}` }])
}
