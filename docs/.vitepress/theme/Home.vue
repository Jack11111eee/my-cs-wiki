<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import Prologue from './prologue/Prologue.vue'
import { MODULES } from './modules.js'
import { data as selections } from './notes.data.js'
import { $, $$, SHADE, ScrollTrigger, gsap, hero, refresh, slat, useKit } from './motion.js'

const { page, frontmatter: fm } = useData()
const prologue = ref(null)
defineExpose({ replay: () => prologue.value?.open() })

const lines = computed(() => {
  const s = fm.value.why.lead.trim()
  return s.includes('\n') ? s.split(/\s*\n\s*/) : s.match(/[^，。、；！？]+[，。、；！？]*/g) ?? []
})
const longest = computed(() => Math.max(1, ...lines.value.map((l) => l.length)))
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

// 从页首按 Tab 也能到达站内邮箱。若卡片还没落定，先把整段排到阅读位置。
function showWriting({ target }) {
  const zone = $('.story-live')
  if (!zone || zone.classList.contains('show-body')) return
  const extra = target.getBoundingClientRect().bottom - $('.stage').getBoundingClientRect().top + 24 - innerHeight
  useKit().goTo($('#why').getBoundingClientRect().top + scrollY + Math.max(0, extra), true)
}

let media, appear
onMounted(() => {
  const { light } = useKit()
  light.tilt = 0
  light.strength = SHADE.home
  const coverBox = $('.open'), slogan = fm.value.say
  media = gsap.matchMedia()
  media.add('(prefers-reduced-motion: reduce)', () => {
    hero.reading = (y) => y > coverBox.offsetHeight * .6
    light.redraw?.()
  })
  media.add('(prefers-reduced-motion: no-preference)', () => {
    appear = cover()
    const zone = $('.amber'), stage = $('.stage'), sheet = $('.sheet'), card = $('.card')
    const lead = $('.lead'), aside = $('.aside'), bar = $('.bar'), buttons = $$('.bar > *')
    zone.classList.add('story-live')

    // 终态由普通文档流排版。只计算从整屏到卡片的位移，文字超出一屏时自然往下读。
    let geometry
    const measure = () => {
      const s = stage.getBoundingClientRect(), c = card.getBoundingClientRect()
      const a = aside.getBoundingClientRect(), h = coverBox.offsetHeight
      const top = c.top - s.top, right = s.right - c.right
      geometry = {
        x: s.left + s.width / 2 - c.left - c.width / 2,
        y: s.top + h / 2 - c.top - c.height / 2,
        scale: Math.min(s.width * .88 / lead.offsetWidth, h * .64 / lead.offsetHeight,
          Math.max(38, s.width * .059) / parseFloat(getComputedStyle(lead).fontSize)),
        clip: `inset(${top}px ${right}px ${s.bottom - c.bottom}px ${c.left - s.left}px round ${getComputedStyle(card).borderRadius})`,
        // 文字所在区域一旦露出，整段即能读。竖排看下缘，横排看右缘。
        clear: Math.min((s.right - a.left + 10) / right, (s.bottom - a.top + 10) / (s.bottom - c.bottom)),
        // 收卡时右边先露出纸面，左右两处顶栏文字各自在底色越过自己时换色。
        limits: buttons.map((el) => {
          const box = el.getBoundingClientRect()
          const y = bar.offsetTop + el.offsetTop + box.height / 2
          return Math.min(y / top, (s.right - box.left - box.width / 2) / right)
        }),
      }
    }
    measure()
    ScrollTrigger.addEventListener('refreshInit', measure)

    // 色温、形状跟着滚动。两段文字都由时间控制显隐，停在哪儿都能读完。
    const shrink = gsap.parseEase('power2.inOut')
    const start = 51, duration = 32
    const update = ({ progress }) => {
      const reading = progress >= .16
      const inset = shrink(gsap.utils.clamp(0, 1, (progress * 100 - start) / duration))
      coverBox.classList.toggle('past', reading)
      zone.classList.toggle('show-lead', reading)
      zone.classList.toggle('show-body', inset >= geometry.clear)
      buttons.forEach((el, i) => el.classList.toggle('on-bright', reading && inset < geometry.limits[i]))
    }
    const distance = () => zone.offsetHeight - stage.offsetHeight
    hero.reading = (y) => y > distance() + 10
    gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: zone, start: 'top top', end: () => '+=' + distance(),
        scrub: true, invalidateOnRefresh: true, onUpdate: update, onRefresh: update,
      },
    })
      .fromTo(sheet, { '--warmth': 1 }, { '--warmth': 0, duration: 23 }, 14)
      .to(light, { tilt: 1.6, strength: 0, duration: 26, ease: 'power2.in' }, 0)
      .fromTo(sheet, { clipPath: 'inset(0px 0px 0px 0px round 0px)' },
        { clipPath: () => geometry.clip, duration, ease: shrink }, start)
      .fromTo(lead, { x: () => geometry.x, y: () => geometry.y, scale: () => geometry.scale },
        { x: 0, y: 0, scale: 1, duration, ease: shrink }, start)
      .to(light, { strength: SHADE.page, duration: 22 }, 68)
      .to({}, { duration: 10 }, 90)
    return () => {
      ScrollTrigger.removeEventListener('refreshInit', measure)
      coverBox.classList.remove('past')
      zone.classList.remove('story-live', 'show-body', 'show-lead')
      buttons.forEach((el) => el.classList.remove('on-bright'))
      appear = null
      $('.typed', coverBox).textContent = slogan
      $('.todo', coverBox).textContent = ''
      slat($('.hero h1', coverBox), 1)
    }
  })
  document.fonts.ready.then(() => { if (appear) ScrollTrigger.refresh() })
})
onBeforeUnmount(() => {
  media?.revert()
  hero.reading = null
})
</script>

<template>
  <main id="home" tabindex="-1">
    <Prologue ref="prologue" @reveal="appear?.restart()" />
    <section class="open">
      <div class="hero">
        <p lang="ja"><span class="sr">{{ fm.say }}</span><span aria-hidden="true"><span class="typed" v-text="fm.say" /><i class="cur" /><span class="todo" /></span></p>
        <h1>{{ page.title }}</h1>
      </div>
    </section>

    <section class="amber" aria-labelledby="why-title">
      <span id="why" class="why-start" tabindex="-1" />
      <div class="stage">
        <div class="sheet" aria-hidden="true" />
        <div class="layout">
          <div class="card">
            <p class="lead" :style="{ '--m': longest }">{{ lines.join('\n') }}</p>
          </div>
          <div class="aside" @focusin="showWriting">
            <h2 id="why-title" tabindex="-1">{{ fm.why.title }}</h2>
            <p v-for="(p, k) in paras" :key="k"><template v-for="(s, i) in p" :key="i">{{ s.t }}<a v-if="s.a" :href="s.href">{{ s.a }}</a></template></p>
          </div>
        </div>
      </div>
    </section>

    <section class="contents" aria-labelledby="where">
      <header class="contents-head">
        <h2 id="where" tabindex="-1">{{ fm.reel }}</h2>
        <span aria-hidden="true">先读一条</span>
      </header>
      <ul>
        <li v-for="m in MODULES" :key="m.link" :class="selections[m.link] ? 'subject' : 'supplement'">
          <a class="subject-link" :href="withBase(m.link)">
            <span class="subject-name">{{ m.name }}</span>
            <span class="subject-count">{{ selections[m.link] ? '全部 ' + selections[m.link].count + ' 条' : m.desc }}</span>
          </a>
          <a v-if="selections[m.link]?.first" class="sample-link"
            :href="withBase(m.link) + '#' + encodeURIComponent(selections[m.link].first.id)">
            <span class="sample-label">先读</span>
            <span class="sample-title">{{ selections[m.link].first.title }}</span>
          </a>
        </li>
      </ul>
    </section>
  </main>
</template>
