<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import NoteList from './NoteList.vue'
import Prologue from './prologue/Prologue.vue'
import { MODULES } from './modules.js'
import { data as groups } from './notes.data.js'
import { $, SHADE, ScrollTrigger, gsap, refresh, slat, useKit } from './motion.js'

const { page, frontmatter: fm } = useData()
const prologue = ref(null)
defineExpose({ replay: () => prologue.value?.open() })

// 某些浏览器首次按 Esc 会直接关闭原生 dialog，早于片尾的延时清理。
// 只接管已经关掉却仍锁着页面的情况，正常退出仍由影片组件处理。
function resumeReading({ target }) {
  const root = document.documentElement
  if (target.open || !root.classList.contains('screening')) return
  root.classList.remove('screening')
  const { light, freezeScroll } = useKit()
  light.suspend?.(false)
  freezeScroll(false)
}

const lines = computed(() => {
  const s = fm.value.why.lead.trim()
  return s.includes('\n') ? s.split(/\s*\n\s*/) : s.match(/[^，。、；！？]+[，。、；！？]*/g) ?? []
})
const longest = computed(() => Math.max(1, ...lines.value.map((l) => l.length)))
const opening = computed(() => lines.value.slice(0, -1).map((l) => l + '\n').join(''))
const paras = computed(() => fm.value.why.body.split('\n').filter((l) => l.trim()).map((l) => {
  const s = l.split(/\[([^\]]+)\]\(([^)\s]+)\)/), out = []
  for (let i = 0; i < s.length; i += 3) out.push({ t: s[i], a: s[i + 1], href: s[i + 2] })
  return out
}))

// 影片结束时沿用原有的亮字和打字节奏，站内回跳直接显示完整封面。
function cover() {
  const typed = $('.typed'), todo = $('.todo'), line = fm.value.say, t = { n: 0 }
  function type() {
    typed.textContent = line.slice(0, Math.round(t.n))
    todo.textContent = line.slice(Math.round(t.n))
  }
  type()
  const tl = gsap.timeline({ paused: true })
    .add(refresh($('.hero h1'), { n: 9, duration: 1.25 }), 0.05)
    .fromTo('.hero .cur', { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.75)
    .to(t, { n: line.length, duration: 1.3, ease: 'none', onUpdate: type }, 0.85)
  if (!document.documentElement.classList.contains('screening')) tl.progress(1)
  return tl
}

// 导语先随封面自然上卷。宽屏上只有它短暂停留，右栏始终按文档顺序滚入。
function story(light, wide) {
  const zone = $('.story'), verse = $('.verse'), lead = $('.lead')
  // 大字开始越过上边缘时再淡出，给已经进入画面的导语让出视线。
  gsap.to('.hero', {
    opacity: 0, ease: 'sine.inOut',
    scrollTrigger: { trigger: '.hero h1', start: 'top 12%', end: 'bottom top', scrub: true },
  })
  if (wide) {
    zone.classList.add('spread')
    // 从排版完成后的栏宽反推起点，字号、视口和字库改变时重新量取。
    const scale = () => Math.min(
      zone.clientWidth * .88 / lead.offsetWidth, verse.offsetHeight * .56 / lead.offsetHeight,
      Math.min(innerWidth * .053, 88) / parseFloat(getComputedStyle(lead).fontSize),
    )
    gsap.fromTo(lead, {
      x: () => (zone.clientWidth - lead.offsetWidth) / 2,
      scale,
    }, {
      x: 0, scale: 1, ease: 'sine.inOut',
      scrollTrigger: {
        trigger: zone, start: 'top top', end: () => '+=' + verse.offsetHeight * .48,
        scrub: true, invalidateOnRefresh: true,
      },
    })
  }

  // 光的色温随滚动连续变化，停手、反向滚动和直接跳转都落在同一张纸上。
  gsap.timeline({
    defaults: { ease: 'sine.inOut' },
    scrollTrigger: { trigger: '.open', start: 'top top', endTrigger: zone, end: 'bottom 35%', scrub: true },
  })
    .to(light, { sun: 1, tilt: .7, duration: 1 })
    .to(light, { sun: 0, tilt: 0, strength: SHADE.page, duration: wide ? 1.7 : 1.1 })
  return () => zone.classList.remove('spread')
}

// 点到视口下沿的分类时，刚好让出前两行。原生开合、历史恢复都不依赖这一步。
function revealGroup({ currentTarget: summary }) {
  const group = summary.parentElement
  if (group.open) return
  requestAnimationFrame(() => {
    if (!group.isConnected || !group.open) return
    const box = summary.getBoundingClientRect()
    const rows = [...group.querySelectorAll('li')].slice(0, 2)
    const height = rows.reduce((h, row) => h + row.offsetHeight, 0)
    const lift = Math.min(box.top - 80, box.bottom + height + 8 - innerHeight)
    if (lift > 0) {
      const { goTo, reduce } = useKit()
      goTo(scrollY + lift, reduce)
    }
  })
}

let media, appear
onMounted(() => {
  const { light } = useKit()
  Object.assign(light, { sun: 0, tilt: 0, strength: SHADE.home })
  const coverBox = $('.open'), slogan = fm.value.say
  media = gsap.matchMedia()
  media.add('(prefers-reduced-motion: no-preference)', () => {
    appear = cover()
    return () => {
      appear = null
      $('.typed', coverBox).textContent = slogan
      $('.todo', coverBox).textContent = ''
      slat($('.hero h1', coverBox), 1)
    }
  })
  media.add({
    all: 'all',
    reduce: '(prefers-reduced-motion: reduce)',
    wide: '(min-width: 861px) and (min-height: 560px)',
  }, ({ conditions }) => {
    if (conditions.reduce) { light.redraw?.(); return }
    return story(light, conditions.wide)
  })
  document.fonts.ready.then(() => { if (appear) ScrollTrigger.refresh() })
})
onBeforeUnmount(() => media?.revert())
</script>

<template>
  <main id="home" tabindex="-1">
    <Prologue ref="prologue" @reveal="appear?.restart()" @close="resumeReading" />
    <section class="open">
      <div class="hero">
        <p lang="ja"><span class="sr">{{ fm.say }}</span><span aria-hidden="true"><span class="typed" v-text="fm.say" /><i class="cur" /><span class="todo" /></span></p>
        <h1>{{ page.title }}</h1>
      </div>
    </section>

    <section class="story spread-grid" aria-labelledby="why-title">
      <div class="verse">
        <p class="lead" :style="{ '--m': longest }">{{ opening }}<span>{{ lines.at(-1) }}</span></p>
      </div>
      <div id="why" class="reason" tabindex="-1">
        <div class="aside">
          <h2 id="why-title" tabindex="-1">{{ fm.why.title }}</h2>
          <p v-for="(p, k) in paras" :key="k"><template v-for="(s, i) in p" :key="i">{{ s.t }}<a v-if="s.a" :href="s.href">{{ s.a }}</a></template></p>
        </div>
      </div>
    </section>

    <section class="contents spread-grid" aria-labelledby="where">
      <h2 id="where" tabindex="-1">{{ fm.reel }}</h2>
      <ul class="subjects">
        <li v-for="m in MODULES" :key="m.link" :class="groups[m.link] ? 'subject' : 'supplement'">
          <details v-if="groups[m.link]">
            <summary @click="revealGroup">
              <span class="subject-name">{{ m.name }}</span>
              <span class="subject-count">{{ groups[m.link].length }} 条</span>
              <i aria-hidden="true" />
            </summary>
            <NoteList :entries="groups[m.link]" :path="withBase(m.link)" />
            <a class="read-group arrow-link" :href="withBase(m.link)">阅读整组<span class="sr">{{ m.name }}</span></a>
          </details>
          <a v-else class="arrow-link" :href="withBase(m.link)">
            <span>{{ m.name }}</span>
            <span class="subject-count">{{ m.desc }}</span>
          </a>
        </li>
      </ul>
    </section>
  </main>
</template>
