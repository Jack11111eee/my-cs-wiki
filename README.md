# my-cs-wiki

比特碎金笺。

在线阅读：https://wiki.niltimeo.com/

## 目录

- [下载数据](docs/insights/data.md) —— 数据获取与下载
- [做研究](docs/insights/research.md) —— 科研流程
- [做项目](docs/insights/project.md) —— 项目构建流程、框架选型
- [用好 Agent](docs/insights/agent.md) —— 与智能体沟通、任务编排
- [动态](docs/activity.md) —— GitHub 贡献记录

## 本地看开场

安装依赖后运行 `npm run docs:dev`，打开终端给出的地址。第一次点击画面启动引擎，等车灯亮起、镜头降到车头后，再点一次出发。右上角可以切换昼夜、静音、暂停或跳过。按 Esc 也能直接进入首页。

- `/?intro=day` 看白天，`/?intro=night` 看夜景，`/#home` 直接阅读，`/#why` 查看写作缘由，`/#where` 直达目录。首页右上角的「目录」里可以「重看开场」。
- [镜头与播放器维护](docs/.vitepress/theme/prologue/README.md) · [制作与素材署名](docs/public/prologue/credits.html)

## 改内容

- 首页的文字在 `docs/index.md`，每条心得在 `docs/insights/*.md` 的 `notes` 里：`title` 短标题、`body` 正文、`old: true` 折叠在上一条下面、`id` 链接锚点（可不填）。也可以 `npm run admin` 打开本地后台改。
- 模块的名字、顺序和首页选文在 `docs/.vitepress/theme/modules.js`。每组的 `pick` 填对应条目的 `id`，标题和条数从正文自动读取。选文移除或折叠后会显示该组第一条。
- 字体是思源宋体和思源黑体。`docs/public/fonts/` 里两份只裁了现有文章用到的字，先加载；新写的生字由完整字库按需补上，不用手动处理。

## 维护

贡献图的数据在 `docs/.vitepress/theme/contrib-data.js`，由 `scripts/fetch-contrib.mjs` 生成。窗口是滚动的「最近一年」，所以天数会在 366–371 之间浮动，数字也会变。

**自动更新**：`.github/workflows/deploy.yml` 每天 UTC 03:17 重建一次站点，构建前先跑取数脚本，数据只进产物、不提交回仓库。脚本有三条降级：

```
① GraphQL（api.github.com）      —— 权威源，图上数字以它为准
      ↓ 失败
② HTML 抓取（零鉴权）            —— 只在仓库快照超过 3 天时才启用
      ↓ 失败
③ 保留仓库里的快照，照常部署
```

②的数字与①有 1–3 的漂移（归日口径不同，不是漏算），所以只在数据已经很旧时才用它。页面底部会标明数据是哪天抓的；用的是哪条路径写在 `contrib-data.js` 的 `source` 里。

**手动更新**：

```bash
node scripts/fetch-contrib.mjs   # 本地用 gh 的登录态，或设 GH_TOKEN
git commit -am "update contrib data" && git push
```

**如果自动更新停了**：仓库连续 60 天无活动，GitHub 会停用定时任务（会发邮件）。到仓库的 Actions 页面手动跑一次 `Deploy VitePress site to Pages`（`Run workflow`）即可恢复。

**如果 GraphQL 一直失败**：说明 Actions 自带的 `GITHUB_TOKEN` 查不了 `contributionsCollection`。建一个 classic PAT（勾 `read:user`）存成仓库 secret `CONTRIB_TOKEN` 即可，workflow 会自动优先用它。
