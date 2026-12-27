<script setup>
defineProps({
  entries: { type: Array, required: true },
  path: { type: String, default: '' },
})
</script>

<template>
  <ol class="toc">
    <li v-for="n in entries" :key="n.id">
      <a :href="path + '#' + encodeURIComponent(n.id)">{{ n.title }}</a>
    </li>
  </ol>
</template>
