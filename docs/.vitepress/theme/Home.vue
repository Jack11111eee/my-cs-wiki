<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useData, withBase } from 'vitepress'
import wide from './img/tablet.webp'
import tall from './img/tablet-portrait.webp'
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

/* 开场的平板图，单位是毫米：屏幕 213×160，图片覆盖的范围和屏幕中心的位置都按渲染时的相机写死 */
const SHOT = {
  wide: { w: 430, h: 270.12, top: 115.06, sw: 213, sh: 160 },
  tall: { w: 330, h: 335.05, top: 145.52, sw: 160, sh: 213 },
}
const ZOOM = 74 // 开场时间线走到这里，平板正好铺满

let ctx, off
onMounted(() => {
  const root = document.documentElement
  const { reduce, light, lenis, goTo } = useKit()
  if (location.hash === '#home') root.classList.add('skip')
  ctx = gsap.context(() => { off = run({ root, reduce, light, lenis, goTo }) })
})
onBeforeUnmount(() => {
  off?.()
  ctx?.revert()
  ctx = hero.top = hero.reading = null
  document.documentElement.classList.remove('skip', 'hold')
  $$('.bar > *').forEach((el) => el.classList.remove('on-dark', 'on-bright'))
})

function run({ root, reduce, light, lenis, goTo }) {
  const css = getComputedStyle(root)
  const [paper, mid, warm, amber] = ['--paper', '--mid', '--warm', '--amber'].map((v) => css.getPropertyValue(v).trim())
  const open = $('.open'), zone = $('.amber'), stage = $('.stage'), sheet = $('.sheet'), layout = $('.layout'), card = $('.card'), slot = $('.lead-slot'), lead = $('.lead')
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

  /* ---------- 开场：黑暗里立着一块发光的平板，迎面放大到铺满，大字再一条条刷出来 ----------
     图上屏幕那块是透明的，底下垫一层真的色块，颜色随滚动从琥珀变回米白 */
  const rig = $('.rig'), screen = $('.screen'), black = $('.black'), canvas = $('#light')
  const cam = { z: 0, rx: 0, ry: 0 }
  let k0 = 1, spots = []                               // spots：站名和按钮各看各的，中心还没被屏幕盖住就用浅色
  const size = () => {
    spots = marks.map((el) => { const r = el.getBoundingClientRect(); return [el, r.left + r.width / 2, r.top + r.height / 2] })
    const W = innerWidth, H = $('.view').clientHeight, land = matchMedia('(orientation: landscape)').matches, s = land ? SHOT.wide : SHOT.tall
    const sw = land ? Math.min(W * 0.46, H * 0.6 * s.sw / s.sh) : Math.min(W * 0.56, H * 0.5 * s.sw / s.sh)
    const K = Math.max(W / sw, H / (sw * s.sh / s.sw)) * 1.06, u = sw * K / s.sw
    k0 = 1 / K
    Object.assign(rig.style, { width: s.w * u + 'px', height: s.h * u + 'px', left: W / 2 - s.w * u / 2 + 'px', top: H / 2 - s.top * u + 'px', transformOrigin: `50% ${s.top * u}px` })
    Object.assign(screen.style, { width: (s.sw + 1) * u + 'px', height: (s.sh + 1) * u + 'px', top: (s.top - s.sh / 2 - 0.5) * u + 'px', borderRadius: 3.4 * u + 'px' })
    pose()
  }
  const pose = () => {
    const far = 1 - cam.z
    gsap.set(rig, { scale: k0 ** far, rotationX: far * cam.rx, rotationY: far * cam.ry, transformPerspective: 1600 })
    const s = screen.getBoundingClientRect()
    for (const [el, x, y] of spots) {
      const outside = x < s.left || x > s.right || y < s.top
      el.classList.toggle('on-dark', cam.z < 1 && outside)
      el.classList.toggle('on-bright', cam.z < 0.93 && !outside)
    }
  }
  const rx = gsap.quickTo(cam, 'rx', { duration: 0.9, ease: 'power3.out', onUpdate: () => cam.z < 1 && pose() })
  const ry = gsap.quickTo(cam, 'ry', { duration: 0.9, ease: 'power3.out' })
  const look = (e) => { ry((e.clientX / innerWidth - 0.5) * 7); rx((0.5 - e.clientY / innerHeight) * 5) }
  addEventListener('pointermove', look, { passive: true })

  const title = $('.hero h1'), typed = $('.typed'), todo = $('.todo'), line = fm.value.say, t = { n: 0 }
  const type = () => { typed.textContent = line.slice(0, Math.round(t.n)); todo.textContent = line.slice(Math.round(t.n)) }
  type()
  const appear = gsap.timeline({ paused: true })
    .add(refresh(title, { n: 9, duration: 1.25 }), 0.05)
    .fromTo('.hero .cur', { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.75)
    .to(t, { n: line.length, duration: 1.3, ease: 'none', onUpdate: type }, 0.85)
    .to('.hero .cur', { opacity: 0, duration: 0.01, repeat: 5, yoyo: true, repeatDelay: 0.42 }, 2.6)
  appear.pause(0)

  const intro = gsap.timeline({ defaults: { ease: 'none' } })
    .fromTo(cam, { z: 0 }, { z: 1, duration: ZOOM, ease: 'sine.inOut', onUpdate: pose }, 0)
    .fromTo(screen, { backgroundColor: amber }, { backgroundColor: mid, duration: 18, ease: 'sine.in' }, 36)
    .to(screen, { backgroundColor: paper, duration: 16, ease: 'sine.out' }, 54)
    .fromTo(light, { strength: 0 }, { strength: SHADE.home, duration: 18 }, 56)
    .set(black, { autoAlpha: 0 }, ZOOM)
    .to({}, { duration: 100 - ZOOM }, ZOOM)
  if (canvas) intro.set(canvas, { zIndex: -1 }, ZOOM)                     // 没有 WebGL 时画布已经撤掉

  /* ---------- 长卷：竖着滚，模块横着走 ---------- */
  const dist = () => Math.max(0, track.scrollWidth - innerWidth)
  const lay = () => { reel.style.height = `calc(100svh + ${dist()}px)` }
  const refit = () => { size(); measure(); lay(); zone.style.height = m.over ? `calc(340vh + ${m.over}px)` : '' }
  refit()
  ScrollTrigger.addEventListener('refreshInit', refit)

  /* ---------- 卡扣：那句话打完之前，页面到大字这一屏为止 ----------
     不拦滚轮和手指，而是先把下面的内容收起来，所以滚轮、触屏、键盘、拖滚动条都一样过不去。
     人一动手才扣上：后退、刷新时浏览器要把页面放回原来的位置，不能挡。
     打完时手还在滑的话，等这一下停了再松开（最多多等 0.8 秒），不然一松开就冲过去了 */
  const SAID = 2.2
  let free = false, held = false, moved = 0
  const latch = (e) => {
    if (e) moved = performance.now()
    const t = appear.time(), sliding = held && t < SAID + 0.8 && performance.now() - moved < 180
    const v = !free && (t < SAID || sliding) && (held || scrollY <= open.offsetHeight - innerHeight + 1)
    if (v === held) return
    held = v
    root.classList.toggle('hold', v)
    lenis?.resize()
  }
  appear.eventCallback('onUpdate', () => { if (held && appear.time() >= SAID) latch() })
  const HANDS = ['wheel', 'touchstart', 'touchmove', 'pointerdown', 'keydown']
  HANDS.forEach((ev) => addEventListener(ev, latch, { passive: true, capture: true }))

  ScrollTrigger.create({
    animation: intro, trigger: open, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (s) => { if (s.progress > 0.735) appear.play(); else if (s.progress < 0.7 && appear.time() > 0) appear.pause(0, false) },   // 此时黑屏已盖住首页，直接归零
  })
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
    free = true                                          // 键盘已经走到后面的模块了，不再扣着
    latch()
    const x = a.offsetLeft - (innerWidth - a.offsetWidth) / 2
    goTo(reel.getBoundingClientRect().top + scrollY + gsap.utils.clamp(0, dist(), x))
  }
  track.addEventListener('focusin', reveal)

  /* ---------- 直接到大字那一屏 ---------- */
  hero.top = () => open.offsetTop + (open.offsetHeight - innerHeight) * 0.86
  const skip = root.classList.contains('skip')
  if (!skip) gsap.fromTo(rig, { opacity: 0 }, { opacity: 1, duration: 1.8, delay: 0.15, ease: 'power2.inOut' })   // 屏幕亮起
  else requestAnimationFrame(() => { goTo(hero.top(), true); ScrollTrigger.update(); requestAnimationFrame(() => root.classList.remove('skip')) })
  document.fonts.ready.then(() => ctx && ScrollTrigger.refresh())

  return () => {
    removeEventListener('pointermove', look)
    HANDS.forEach((ev) => removeEventListener(ev, latch, { capture: true }))
    ScrollTrigger.removeEventListener('refreshInit', refit)
    if (canvas) canvas.style.zIndex = ''
    root.style.backgroundColor = ''
  }
}
</script>

<template>
  <main tabindex="-1">
    <section class="open">
      <div class="view">
        <div class="hero">
          <p lang="ja"><span class="sr">{{ fm.say }}</span><span aria-hidden="true"><span class="typed" v-text="fm.say" /><i class="cur" /><span class="todo" /></span></p>
          <h1>{{ page.title }}</h1>
        </div>
        <div class="black" aria-hidden="true">
          <div class="rig">
            <div class="screen" />
            <picture><source media="(orientation: portrait)" :srcset="tall"><img :src="wide" alt="" fetchpriority="high"></picture>
          </div>
        </div>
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
