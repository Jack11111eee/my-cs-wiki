<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import Prologue from './prologue/Prologue.vue'
import { MODULES } from './modules.js'
import { data as noteCounts } from './notes.data.js'
import { $, $$, SHADE, ScrollTrigger, gsap, hero, refresh, useKit } from './motion.js'

const { page, frontmatter: fm } = useData()

/* 大字那句写了换行就按换行断，没写就按标点断，每一行不再折行；字号按最长的一行算，手机上也放得下 */
const lines = computed(() => { const s = fm.value.why.lead.trim(); return s.includes('\n') ? s.split(/\s*\n\s*/) : s.match(/[^，。、；！？]+[，。、；！？]*/g) ?? [] })
const longest = computed(() => Math.max(...lines.value.map((l) => l.length)))
/* 正文一行一段，[文字](网址) 是链接：切成「文字、链接文字、网址」三个一组 */
const paras = computed(() => fm.value.why.body.split('\n').filter((l) => l.trim()).map((l) => {
  const s = l.split(/\[([^\]]+)\]\(([^)\s]+)\)/), out = []
  for (let i = 0; i < s.length; i += 3) out.push({ t: s[i], a: s[i + 1], href: s[i + 2] })
  return out
}))

const prologue = ref(null)
let ctx, off, appear

onMounted(() => {
  ctx = gsap.context(() => { off = run(useKit()) })
})
onBeforeUnmount(() => {
  off?.()
  ctx?.revert()
  ctx = appear = hero.reading = null
  $$('.bar > *').forEach((el) => el.classList.remove('on-bright'))
})

function run({ reduce, light, goTo }) {
  const root = document.documentElement
  const css = getComputedStyle(root)
  const [paper, warm, amber] = ['--paper', '--warm', '--amber'].map((v) => css.getPropertyValue(v).trim())
  const zone = $('.amber'), stage = $('.stage'), sheet = $('.sheet'), layout = $('.layout'), card = $('.card'), slot = $('.lead-slot'), lead = $('.lead')
  const chars = $$('.ch', lead), marks = $$('.bar > *'), reel = $('.reel'), track = $('.track')
  const tint = (cls, fn) => marks.forEach((el) => el.classList.toggle(cls, fn(el)))
  light.tilt = 0
  light.strength = SHADE.home

  /* ---------- 橙色：蜜桃 → 琥珀铺满 → 收成一块平板大小的卡片，右边讲为什么写 ---------- */
  let m
  const measure = () => {
    const W = stage.clientWidth, H = stage.clientHeight
    const k = Math.min(1, slot.offsetWidth / lead.offsetWidth)
    slot.style.height = lead.offsetHeight * k + 'px'
    const s = layout.getBoundingClientRect(), c = card.getBoundingClientRect(), q = slot.getBoundingClientRect()
    m = {
      k,
      over: Math.max(0, layout.offsetHeight - H),          // 小屏上文字比一屏长，多出来的这一截接着往上滚
      x: q.left + q.width / 2 - s.left - W / 2,
      y: q.top + q.height / 2 - s.top - H / 2,
      clip: `inset(${c.top - s.top}px ${s.right - c.right}px ${H - (c.bottom - s.top)}px ${c.left - s.left}px round 28px)`,
    }
  }
  measure()
  gsap.set(lead, { xPercent: -50, yPercent: -50, x: 0, y: 0 })
  gsap.set(chars, { opacity: 0, y: -10, z: 25, rotationX: 10, transformPerspective: 900 })
  gsap.set('.aside > *', { opacity: 0, x: 90 })

  // 前半段变的是整页底色，影子在底色上、文字下；铺满那一刻换成同色的卡片层再往里收
  const tl = gsap.timeline({ defaults: { ease: 'none' } })
  tl.fromTo(root, { backgroundColor: paper }, { backgroundColor: warm, duration: 20, ease: 'sine.inOut' }, 0)
    .to(chars, { opacity: 1, y: 0, z: 0, rotationX: 0, ease: 'power3.out', duration: 6, stagger: { amount: 12 } }, light.dark ? 11 : 6)      // 关灯时等底色亮起来再出字
    .to(root, { backgroundColor: amber, duration: 18, ease: 'sine.inOut' }, 24)
    .fromTo(light, { strength: SHADE.home }, { strength: 0, duration: 16, immediateRender: false }, 24)
    .set(sheet, { autoAlpha: 1 }, 45)
    .set(root, { backgroundColor: paper }, 46)
    .fromTo(sheet, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: () => m.clip, duration: 22, ease: 'power2.inOut' }, 48)
    .to(lead, { x: () => m.x, y: () => m.y, scale: () => m.k, duration: 22, ease: 'power2.inOut' }, 48)
    .to('.aside > *', { opacity: 1, x: 0, duration: 14, stagger: 3, ease: 'power2.out' }, 64)
    .fromTo(light, { strength: 0 }, { strength: SHADE.home, duration: 16, immediateRender: false }, 70)
    .to({}, { duration: 14 }, 90)

  if (reduce) {
    tl.progress(1)
    light.redraw?.()
    const again = () => { measure(); tl.invalidate().progress(0).progress(1) }
    addEventListener('resize', again)
    document.fonts.ready.then(() => ctx && again())
    return () => removeEventListener('resize', again)
  }

  // 车底遮住画面时亮起站名，直接从站内回首页则正常展示。
  const title = $('.hero h1'), typed = $('.typed'), todo = $('.todo'), line = fm.value.say, t = { n: 0 }
  const type = () => { typed.textContent = line.slice(0, Math.round(t.n)); todo.textContent = line.slice(Math.round(t.n)) }
  type()
  appear = gsap.timeline({ paused: true })
    .add(refresh(title, { n: 9, duration: 1.25 }), 0.05)
    .fromTo('.hero .cur', { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.75)
    .to(t, { n: line.length, duration: 1.3, ease: 'none', onUpdate: type }, 0.85)
    .to('.hero .cur', { opacity: 0, duration: 0.01, repeat: 5, yoyo: true, repeatDelay: 0.42 }, 2.6)
  if (!root.classList.contains('screening')) appear.progress(1)

  /* ---------- 长卷：竖着滚，模块横着走 ---------- */
  const dist = () => Math.max(0, track.scrollWidth - innerWidth)
  const lay = () => { reel.style.height = `calc(100svh + ${dist()}px)` }
  const refit = () => { measure(); lay(); zone.style.height = m.over ? `calc(340vh + ${m.over}px)` : '' }
  refit()
  ScrollTrigger.addEventListener('refreshInit', refit)

  const amberOn = { v: false }
  ScrollTrigger.create({
    animation: tl, trigger: zone, start: 'top 45%', end: () => `bottom bottom+=${m.over}`, scrub: true, invalidateOnRefresh: true,
    onUpdate: (s) => { const p = s.progress * tl.duration(), v = p > 12 && p < 58; if (v !== amberOn.v) { amberOn.v = v; tint('on-bright', () => v) } },
  })
  const rise = gsap.to([sheet, layout], { y: () => -m.over, ease: 'none', scrollTrigger: { trigger: zone, start: () => `bottom bottom+=${m.over}`, end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } })
  hero.reading = (y) => y > rise.scrollTrigger.start + 40 && y < reel.offsetTop - innerHeight * 0.12
  const out = { trigger: zone, start: 'top bottom', end: 'top 22%', scrub: true }
  gsap.to('.hero', { opacity: 0, ease: 'power1.in', scrollTrigger: out })
  gsap.fromTo(light, { tilt: 0 }, { tilt: 1.6, ease: 'none', scrollTrigger: { ...out, end: 'top top' } })

  const slide = gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: reel, start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } })
  gsap.fromTo(light, { tilt: 1.6 }, { tilt: 4, ease: 'none', immediateRender: false, scrollTrigger: { trigger: reel, start: 'top bottom', end: 'bottom bottom', scrub: true } })
  // 刚进长卷就看得见的几块跟着整屏一起刷出来，后面的横着走进来时再刷
  $$('.reel h2, .tile b').forEach((el, i) => {
    const tw = refresh(el, { n: 6, duration: 0.8, paused: true, delay: i * 0.06 })
    const inFirst = el.getBoundingClientRect().left < innerWidth * 0.9
    ScrollTrigger.create(inFirst
      ? { trigger: reel, start: 'top 45%', once: true, onEnter: () => tw.play() }
      : { trigger: el, containerAnimation: slide, start: 'left 92%', once: true, onEnter: () => tw.delay(0).play() })
  })
  // 键盘 Tab 到画面外的模块时，把页面滚到它那里
  const reveal = (e) => {
    const a = e.target.closest('.tile')
    if (!a?.matches(':focus-visible')) return
    const x = a.offsetLeft - (innerWidth - a.offsetWidth) / 2
    goTo(reel.getBoundingClientRect().top + scrollY + gsap.utils.clamp(0, dist(), x))
  }
  track.addEventListener('focusin', reveal)

  document.fonts.ready.then(() => ctx && ScrollTrigger.refresh())

  return () => {
    track.removeEventListener('focusin', reveal)
    ScrollTrigger.removeEventListener('refreshInit', refit)
    root.style.backgroundColor = ''
  }
}
</script>

<template>
  <main id="home" tabindex="-1">
    <Prologue ref="prologue" @reveal="appear?.restart()" />
    <section class="open">
      <div class="view">
        <div class="hero">
          <p lang="ja"><span class="sr">{{ fm.say }}</span><span aria-hidden="true"><span class="typed" v-text="fm.say" /><i class="cur" /><span class="todo" /></span></p>
          <h1>{{ page.title }}</h1>
        </div>
        <button type="button" class="replay" @click="prologue.open()">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="12" cy="12" r="10" /><path d="m10 8 6 4-6 4z" /></svg>
          重看开场
        </button>
      </div>
    </section>

    <section class="amber" aria-labelledby="why">
      <div class="stage">
        <div class="sheet" />
        <div class="layout">
          <div class="card">
            <p class="lead" :style="{ '--m': longest }">
              <span class="sr">{{ lines.join('') }}</span>
              <span aria-hidden="true"><span v-for="(l, k) in lines" :key="k" class="keep"><span v-for="(c, i) in l" :key="i" class="ch">{{ c }}</span></span></span>
            </p>
            <div class="lead-slot" aria-hidden="true" />
          </div>
          <div class="aside">
            <h2 id="why">{{ fm.why.title }}</h2>
            <p v-for="(p, k) in paras" :key="k"><template v-for="(s, i) in p" :key="i">{{ s.t }}<a v-if="s.a" :href="s.href">{{ s.a }}</a></template></p>
          </div>
        </div>
      </div>
    </section>

    <section class="reel" aria-labelledby="where">
      <div class="view">
        <div class="track">
          <h2 id="where">{{ fm.reel }}</h2>
          <a v-for="m in MODULES" :key="m.link" class="tile" :href="withBase(m.link)">
            <span class="fill" aria-hidden="true"><i v-for="n in 8" :key="n" /></span>
            <span class="meta">{{ m.desc }}<em v-if="noteCounts[m.link]">{{ noteCounts[m.link] }} 条</em></span>
            <b>{{ m.name }}</b>
          </a>
        </div>
      </div>
    </section>
  </main>
</template>
