<script setup>
import { computed, nextTick, onMounted, provide, ref } from 'vue'
import { useData, useRouter, withBase } from 'vitepress'
import { MODULES } from './modules.js'
import { $, $$, gsap, hero, refresh, useKit } from './motion.js'
import Home from './Home.vue'
import Notes from './Notes.vue'
import Activity from './Activity.vue'
import NotFound from './NotFound.vue'
import SiteFooter from './SiteFooter.vue'

const { page } = useData()
const router = useRouter()

const view = computed(() => {
  const p = page.value
  if (p.isNotFound) return NotFound
  if (p.relativePath === 'index.md') return Home
  return p.relativePath.startsWith('insights/') ? Notes : Activity
})
const here = computed(() => '/' + page.value.relativePath.replace(/(index)?\.md$/, ''))
const isHere = (link) => (here.value === link && !page.value.isNotFound ? 'page' : undefined)

const dark = ref(true), homeTheme = ref(0)
provide('dark', dark)

onMounted(() => {
  const root = document.documentElement
  const { reduce, light, lenis, goTo } = useKit()
  dark.value = root.classList.contains('dark')

  /* 正文字体只裁了现有文章用到的字，以后新写的生字由完整字库补上（见 config.mts 的 buildEnd）。
     放在首屏之后加载；没有生字时浏览器只取这份索引，不会下载字体 */
  if (import.meta.env.PROD) for (const f of ['serif', 'sans'])
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: withBase(`/fonts/rest/${f}/index.css`) }))

  /* ---------- 右侧栏 ---------- */
  const btn = $('.burger'), panel = $('#menu'), veil = $('.veil'), mark = $('.mark', panel), lamp = $('.lamp', panel)
  const items = [...$$('li', panel), lamp], links = $$('a', panel)
  let open = false
  const put = (el, now) => {
    if (!el) { gsap.set(mark, { autoAlpha: 0 }); return }
    gsap.to(mark, { autoAlpha: 1, y: el.offsetTop + (el.offsetHeight - mark.offsetHeight) / 2, duration: now ? 0 : 0.45, ease: 'power3.out', overwrite: 'auto' })
  }
  const current = () => $('[aria-current]', panel)
  links.forEach((a) => ['pointerenter', 'focus'].forEach((ev) => a.addEventListener(ev, () => put(a))))
  panel.addEventListener('pointerleave', () => put(current()))

  const tl = gsap.timeline({ paused: true, onReverseComplete: () => { panel.style.visibility = 'hidden' } })
  tl.fromTo(veil, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'none' }, 0)
    .fromTo($$('.slats i', panel), { scaleY: 0 }, { scaleY: 1, duration: 0.5, stagger: 0.035, ease: 'power3.inOut' }, 0)
    .fromTo(mark, { scaleY: 0 }, { scaleY: 1, duration: 0.35, ease: 'power3.out' }, 0.62)
  items.forEach((el, i) => tl.add(refresh(el, { n: 5, duration: 0.55 }), 0.3 + i * 0.05))
  tl.pause(0)

  const setMenu = (v, now) => {
    if (v === open && !now) return
    open = v
    root.classList.toggle('menu-open', v)
    btn.setAttribute('aria-expanded', v)
    btn.setAttribute('aria-label', v ? '关闭目录' : '打开目录')
    panel.inert = !v
    if (v) { panel.style.visibility = 'visible'; put(current(), true); lenis?.stop() } else lenis?.start()
    if (reduce || now) { tl.progress(v ? 1 : 0).pause(); if (!v) panel.style.visibility = 'hidden' }
    else if (v) tl.timeScale(1).play()
    else tl.timeScale(1.7).reverse()
  }
  btn.addEventListener('click', () => setMenu(!open))
  veil.addEventListener('click', () => setMenu(false))
  addEventListener('keydown', (e) => {
    if (!open) return
    if (e.key === 'Escape') { setMenu(false); btn.focus() }
    if (e.key === 'Tab') {                               // 焦点只在按钮和栏内循环
      const ring = [btn, ...links, lamp], i = ring.indexOf(document.activeElement)
      e.preventDefault()
      ring[(i + (e.shiftKey ? -1 : 1) + ring.length) % ring.length].focus()
    }
  })

  /* ---------- 顶栏：往下读时收走，往回滚再出现，不和正文叠在一起 ----------
     首页只有「为什么做」那段文字往上走的时候需要收 */
  let last = 0
  addEventListener('scroll', () => {
    const y = scrollY, d = y - last
    if (Math.abs(d) < 4 && y > 4) return
    last = y
    const on = view.value === Home ? !!hero.reading?.(y) : y > innerHeight * 0.12
    root.classList.toggle('bar-away', on && d > 0 && !open)
    root.classList.toggle('bar-over', on)
  }, { passive: true })

  /* ---------- 开灯 / 关灯 ---------- */
  lamp.addEventListener('click', () => {
    const v = !dark.value
    root.classList.toggle('dark', v)
    try { localStorage.setItem('wiki-light', v ? 'off' : 'on') } catch {}
    light.dark = +v
    light.redraw?.()
    dark.value = v
    homeTheme.value++  // 只在手动切换明暗时重算首页配色，首次恢复偏好时保留影片
  })

  /* ---------- 换页：旧页一条条刷成白纸，新页再一条条刷出来 ---------- */
  const bars = $$('.wipe i')
  const path = (href) => new URL(href, location.href).pathname.replace(/(index)?(\.html)?$/, '')
  let wiped = false
  router.onBeforeRouteChange = async (href) => {
    if (path(href) === path(location.href)) return
    setMenu(false)
    if (reduce) return
    wiped = true
    await gsap.fromTo(bars, { scaleY: 0 }, { scaleY: 1, duration: 0.42, stagger: 0.03, ease: 'power3.inOut' })
  }
  router.onAfterRouteChange = async () => {
    await nextTick()
    if (open) setMenu(false, true)
    gsap.set(bars, { scaleY: 0 })
    root.classList.remove('bar-away', 'bar-over')
    last = scrollY
    if (wiped) $('main')?.focus({ preventScroll: true })
    wiped = false
  }

  /* 站内链接都走这里（外层的 vp-raw 让 VitePress 自己的点击处理让开） */
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]')
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return
    if (a.origin !== location.origin || /\.(?!html$)[a-z0-9]+$/i.test(a.pathname)) return
    e.preventDefault()
    if (path(a.href) !== path(location.href)) { router.go(a.href); return }
    setMenu(false)
    if (a.hash !== location.hash) history.pushState({}, '', a.href)
    const to = a.hash && document.getElementById(decodeURIComponent(a.hash.slice(1)))
    goTo(to ? to.getBoundingClientRect().top + scrollY : 0)
  })

  /* ---------- 复制提示词 ---------- */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest?.('[data-copy]')
    if (!b) return
    const text = b.previousElementSibling.textContent.trim()
    try { await navigator.clipboard.writeText(text) } catch {
      const t = Object.assign(document.createElement('textarea'), { value: text })
      t.style.cssText = 'position:fixed;opacity:0'
      document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); b.focus()
    }
    b.textContent = '已复制'
    clearTimeout(b.timer)
    b.timer = setTimeout(() => { b.textContent = '复制全文' }, 1800)
  })
})
</script>

<template>
  <div class="site vp-raw">
    <canvas id="light" aria-hidden="true" />
    <header class="bar">
      <a class="home" :href="withBase('/#home')">my-cs-wiki</a>
      <button class="burger" type="button" aria-label="打开目录" aria-expanded="false" aria-controls="menu"><i /><i /></button>
    </header>
    <div class="veil" />
    <nav id="menu" class="menu" aria-label="目录" inert>
      <div class="slats" aria-hidden="true"><i v-for="n in 9" :key="n" /></div>
      <ul>
        <li><a :href="withBase('/#home')" :aria-current="isHere('/')">首页</a></li>
        <li v-for="m in MODULES" :key="m.link"><a :href="withBase(m.link)" :aria-current="isHere(m.link)">{{ m.name }}</a></li>
        <i class="cur mark" aria-hidden="true" />
      </ul>
      <button class="lamp" type="button">{{ dark ? '开灯' : '关灯' }}</button>
    </nav>
    <div class="wipe" aria-hidden="true"><i v-for="n in 10" :key="n" /></div>
    <component :is="view" :key="page.relativePath + (view === Home ? homeTheme : '')" />
    <SiteFooter />
  </div>
</template>
