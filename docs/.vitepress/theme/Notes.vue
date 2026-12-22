<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { Content, useData, withBase } from 'vitepress'
import { MODULES } from './modules.js'
import { $, $$, SHADE, ScrollTrigger, fitTitle, gsap, refresh, refreshOnView, useKit } from './motion.js'

const { page, frontmatter } = useData()
const toc = computed(() => (frontmatter.value.notes ?? []).map((n, i) => ({ ...n, id: n.id || `n${i + 1}` })).filter((n) => !n.old))
const next = computed(() => {
  const i = MODULES.findIndex((m) => '/' + page.value.relativePath === m.link + '.md')
  return MODULES[(i + 1) % MODULES.length]
})

let ctx
onMounted(() => {
  const { reduce, light } = useKit()
  light.tilt = 0
  light.strength = SHADE.page
  fitTitle($('.top h1'))
  ctx = gsap.context(() => {
    $$('.note details').forEach((d) => d.addEventListener('toggle', () => ScrollTrigger.refresh()))
    if (reduce) { light.redraw?.(); return }
    gsap.fromTo(light, { strength: 0 }, { strength: SHADE.page, duration: 1.6, ease: 'power2.out' })
    refresh($('.top h1'), { n: 9, duration: 1.25, delay: 0.05 })
    $$('.toc li').forEach((li, i) => refresh(li, { n: 3, duration: 0.6, delay: 0.55 + i * 0.05 }))
    $$('.note h2').forEach((h) => refreshOnView(h, { n: 6, duration: 0.8 }))
    gsap.to('.top h1', { yPercent: -16, opacity: 0, ease: 'power1.in', scrollTrigger: { trigger: '.top', start: 'top top', end: 'bottom 12%', scrub: true } })
  })
  document.fonts.ready.then(() => { if (ctx) { fitTitle($('.top h1')); ScrollTrigger.refresh() } })
})
onBeforeUnmount(() => { ctx?.revert(); ctx = null })
</script>

<template>
  <main tabindex="-1">
    <header class="top" :style="{ '--n': page.title.length }">
      <ol class="toc">
        <li v-for="n in toc" :key="n.id"><a :href="'#' + n.id">{{ n.title }}</a></li>
      </ol>
      <h1>{{ page.title }}</h1>
    </header>
    <Content class="read" />
    <div class="next"><p>接着看</p><a :href="withBase(next.link)">{{ next.name }}</a></div>
  </main>
</template>
