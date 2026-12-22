<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import { Content, useData } from 'vitepress'
import { CONTRIB } from './contrib-data.js'
import { $, $$, SHADE, ScrollTrigger, fitTitle, gsap, refresh, refreshOnView, useKit } from './motion.js'

const { page } = useData()
const max = Math.max(...CONTRIB.days)
const day = new Date(Date.parse(CONTRIB.start + 'T00:00:00Z') + CONTRIB.days.indexOf(max) * 864e5)
const facts = [
  ['最近一年', `${CONTRIB.total.toLocaleString('en-US')} 次贡献`],
  ['有动静的日子', `${CONTRIB.days.filter(Boolean).length} 天`],
  ['最忙的一天', `${day.getUTCMonth() + 1} 月 ${day.getUTCDate()} 日，${max} 次`],
]

let ctx
onMounted(() => {
  const { reduce, light } = useKit()
  light.tilt = 0
  light.strength = SHADE.page
  fitTitle($('.top h1'))
  ctx = gsap.context(() => {
    if (reduce) { light.redraw?.(); return }
    gsap.fromTo(light, { strength: 0 }, { strength: SHADE.page, duration: 1.6, ease: 'power2.out' })
    refresh($('.top h1'), { n: 9, duration: 1.25, delay: 0.05 })
    refresh($('.gh'), { n: 4, duration: 0.6, delay: 0.85 })
    $$('.facts > div').forEach((el, i) => refresh(el, { n: 3, duration: 0.6, delay: 0.55 + i * 0.05 }))
    $$('.chart h2').forEach((h) => refreshOnView(h, { n: 6, duration: 0.8 }))
    gsap.to('.name', { yPercent: -16, opacity: 0, ease: 'power1.in', scrollTrigger: { trigger: '.top', start: 'top top', end: 'bottom 12%', scrub: true } })
  })
  document.fonts.ready.then(() => { if (ctx) { fitTitle($('.top h1')); ScrollTrigger.refresh() } })
})
onBeforeUnmount(() => { ctx?.revert(); ctx = null })
</script>

<template>
  <main tabindex="-1">
    <header class="top" :style="{ '--n': page.title.length }">
      <dl class="facts"><div v-for="[k, v] in facts" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></div></dl>
      <div class="name">
        <h1>{{ page.title }}</h1>
        <a class="gh" :href="`https://github.com/${CONTRIB.login}`" target="_blank" rel="noopener" aria-label="我的 GitHub 主页">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" /></svg>
        </a>
      </div>
    </header>
    <Content class="activity" />
  </main>
</template>
