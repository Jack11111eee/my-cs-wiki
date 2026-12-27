<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { Content, useData, withBase } from 'vitepress'
import { MODULES, noteIndex } from './modules.js'
import { $, SHADE, fitTitle, gsap, refresh, useKit } from './motion.js'

const { page, frontmatter } = useData()
const toc = computed(() => noteIndex(frontmatter.value.notes))
const next = computed(() => {
  const i = MODULES.findIndex((m) => '/' + page.value.relativePath === m.link + '.md')
  return MODULES[(i + 1) % MODULES.length]
})

let ctx
onMounted(() => {
  const { reduce, light } = useKit()
  light.tilt = 0
  light.strength = SHADE.page
  const title = $('.reading h1')
  fitTitle(title)
  document.fonts.ready.then(() => { if (title.isConnected) fitTitle(title) })
  if (reduce || location.hash) { light.redraw?.(); return }
  ctx = gsap.context(() => {
    gsap.fromTo(light, { strength: 0 }, { strength: SHADE.page, duration: 1, ease: 'power2.out' })
    refresh(title, { n: 7, duration: .65 })
  })
})
onBeforeUnmount(() => ctx?.revert())
</script>

<template>
  <main class="reading" tabindex="-1">
    <header class="top" :style="{ '--n': page.title.length }">
      <h1>{{ page.title }}</h1>
      <nav aria-label="这组心得">
        <ol class="toc">
          <li v-for="n in toc" :key="n.id"><a :href="'#' + encodeURIComponent(n.id)">{{ n.title }}</a></li>
        </ol>
      </nav>
    </header>
    <Content class="read" />
    <nav class="next" aria-label="继续阅读">
      <div>
        <p>接着看</p>
        <a class="next-title" :href="withBase(next.link)">{{ next.name }}</a>
      </div>
      <a class="grow" :href="withBase('/#where')">全部目录</a>
    </nav>
  </main>
</template>
