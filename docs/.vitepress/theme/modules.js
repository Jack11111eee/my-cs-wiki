/* 全站的模块：首页长卷、右侧栏、阅读页末尾的「接着看」都从这里取，顺序也以这里为准。
   名字和每条心得的标题在 docs/insights/*.md 里各有一份，改名时两边一起改。 */
export const MODULES = [
  { name: '下载数据', desc: '数据获取与下载', link: '/insights/data' },
  { name: '做研究', desc: '科研流程', link: '/insights/research' },
  { name: '做项目', desc: '项目构建流程、框架选型', link: '/insights/project' },
  { name: '用好 Agent', desc: '与智能体沟通、任务编排', link: '/insights/agent' },
  { name: '动态', desc: 'GitHub 贡献记录', link: '/activity' },
]
