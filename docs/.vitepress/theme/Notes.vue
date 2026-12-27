<script setup>
import { computed, onMounted } from 'vue'
import { Content, useData, withBase } from 'vitepress'
import NoteList from './NoteList.vue'
import { MODULES, noteIndex } from './modules.js'
import { SHADE, useKit } from './motion.js'

const { page, frontmatter } = useData()
const toc = computed(() => noteIndex(frontmatter.value.notes))
const next = computed(() => {
  const i = MODULES.findIndex((m) => '/' + page.value.relativePath === m.link + '.md')
  return MODULES[(i + 1) % MODULES.length]
})

onMounted(() => {
  const { light } = useKit()
  Object.assign(light, { tilt: 0, sun: 0, strength: SHADE.page })
  light.redraw?.()
})
</script>

<template>
  <main class="reading" tabindex="-1">
    <header class="chapter spread-grid">
      <div class="chapter-title">
        <a class="back-index arrow-link" :href="withBase('/#where')">全部目录</a>
        <h1>{{ page.title }}</h1>
      </div>
      <nav aria-label="这组心得">
        <NoteList :entries="toc" />
      </nav>
    </header>
    <Content class="read" />
    <nav class="next" aria-label="继续阅读">
      <div>
        <p>接着看</p>
        <a class="next-title arrow-link" :href="withBase(next.link)">{{ next.name }}</a>
      </div>
      <a class="grow" :href="withBase('/#where')">全部目录</a>
    </nav>
  </main>
</template>
