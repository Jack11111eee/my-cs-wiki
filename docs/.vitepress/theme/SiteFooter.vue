<script setup>
import { useData, withBase } from 'vitepress'
const { page } = useData()
</script>

<template>
  <footer class="foot">
    <p>
      Copyright © 2026 Jackkkkk1e<span aria-hidden="true"> · </span>Content licensed under
      <a class="grow" href="https://creativecommons.org/licenses/by-nc-nd/4.0/" rel="license noopener noreferrer" target="_blank">CC BY-NC-ND 4.0</a>
    </p>
    <a v-if="page.relativePath === 'index.md'" class="grow" :href="withBase('/prologue/credits.html')" target="_blank" rel="noopener">开场影片制作与署名</a>
    <p>Contact: <a class="grow" href="mailto:jackkkkk1e@proton.me">jackkkkk1e@proton.me</a></p>
  </footer>
</template>
