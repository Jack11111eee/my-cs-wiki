<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData, useRouter, withBase } from 'vitepress'
import { $, $$, gsap, useKit } from './motion.js'
import Home from './Home.vue'
import Notes from './Notes.vue'
import Activity from './Activity.vue'
import NotFound from './NotFound.vue'
import SiteMenu from './SiteMenu.vue'
import SiteFooter from './SiteFooter.vue'

const { page } = useData()
const router = useRouter()
const menu = ref(null), content = ref(null)
const view = computed(() => {
  const p = page.value
  if (p.isNotFound) return NotFound
  if (p.relativePath === 'index.md') return Home
  return p.relativePath.startsWith('insights/') ? Notes : Activity
})

const dark = ref(true)
function toggleLight() {
  const { light } = useKit()
  dark.value = !dark.value
  document.documentElement.classList.toggle('dark', dark.value)
  try { localStorage.setItem('wiki-light', dark.value ? 'off' : 'on') } catch {}
  light.dark = +dark.value
  light.redraw?.()
}

function destination(hash) {
  if (!hash) return null
  try { return document.getElementById(decodeURIComponent(hash.slice(1))) } catch { return null }
}

// VitePress 记录跨页跳转时的卷动位置。另记一次点击来自哪里，后退时让 Tab 从那里接着走。
const visits = new Map()
let here, traveling = false, frame
function remember(link) {
  if (here) visits.set(here, { y: scrollY, link: link?.closest('main') ? link.href : null })
}
function travel(event) {
  remember()
  traveling = event.state !== null
  cancelAnimationFrame(frame)
  menu.value.close()
  useKit().lenis?.reset()
  // 在地址栏直接替换当前页面的 #锚点时，浏览器不带 state，VitePress 会跳过。
  if (!traveling) frame = requestAnimationFrame(land)
}
function restoredFocus(link) {
  if (link) {
    const from = $$('main a[href]').find((a) => a.href === link &&
      a.getBoundingClientRect().bottom > 0 && a.getBoundingClientRect().top < innerHeight)
    if (from) return from
  }
  return $$('.note h2, #where, .show-body #why-title').findLast((h) => h.getBoundingClientRect().top < innerHeight * .4)
}
function land() {
  here = location.href
  const previous = visits.get(here)
  const saved = traveling ? history.state?.scrollPosition ?? previous?.y : null
  traveling = false
  const to = destination(location.hash)
  const offset = to ? parseFloat(getComputedStyle(to).scrollMarginTop) || 0 : 0
  const y = to ? to.getBoundingClientRect().top + scrollY - offset : 0
  useKit().goTo(saved ?? Math.max(0, y), true)
  menu.value.arrive()
  let focus = to
  if (saved != null) focus = restoredFocus(previous?.link)
  else if (to?.matches('.note')) focus = $('h2', to)
  else if (to?.id === 'why') focus = $('#why-title')
  focus ??= $('main')
  focus?.focus({ preventScroll: true })
}

function jump(hash, search = '') {
  if (hash !== location.hash || search !== location.search) {
    history.replaceState({ ...history.state, scrollPosition: scrollY }, '')
    history.pushState({}, '', location.pathname + search + hash)
  }
  land()
}
function replay() {
  remember()
  jump('#home', location.search)
  content.value?.replay()
}
function visit(e) {
  const a = e.target.closest?.('a[href]')
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return
  if (a.origin !== location.origin || /\.(?!html$)[a-z0-9]+$/i.test(a.pathname)) return
  e.preventDefault()
  remember(a)
  menu.value.close()
  const path = (url) => url.pathname.replace(/(index)?(\.html)?$/, '')
  if (path(a) !== path(location)) {
    router.go(a.href)
    return
  }
  jump(a.hash, a.search)
}

async function copy(e) {
  const button = e.target.closest?.('[data-copy]')
  if (!button) return
  const link = button.dataset.copy === 'link'
  const text = link
    ? location.origin + location.pathname + '#' + encodeURIComponent(button.closest('.note').id)
    : $('.prompt-body', button.closest('.prompt')).textContent
  let ok = false
  try {
    await navigator.clipboard.writeText(text)
    ok = true
  } catch {
    const tmp = Object.assign(document.createElement('textarea'), { value: text })
    tmp.style.cssText = 'position:fixed;top:0;opacity:0'
    document.body.append(tmp)
    tmp.select()
    try { ok = document.execCommand('copy') } catch {}
    tmp.remove()
    button.focus({ preventScroll: true })
  }
  if (!button.isConnected) return
  const message = $('span', button)
  message.textContent = ok ? '已复制' : '请手动复制'
  button.classList.add('feedback')
  // 剪贴板被禁用时，提示词可直接选中，直链也临时提供一个可选中的文本框。
  if (!ok && link) {
    const field = Object.assign(document.createElement('input'), { className: 'copy-fallback', readOnly: true, value: text })
    field.setAttribute('aria-label', '这条心得的链接，可手动复制')
    button.closest('.note-heading').after(field)
    field.addEventListener('blur', () => field.remove(), { once: true })
    field.addEventListener('keydown', (event) => { if (event.key === 'Escape') button.focus() })
    field.select()
  } else if (!ok) {
    const selection = getSelection()
    selection?.selectAllChildren($('.prompt-body', button.closest('.prompt')))
  }
  clearTimeout(button.timer)
  button.timer = setTimeout(() => {
    button.classList.remove('feedback')
    message.textContent = link ? '复制链接' : '复制提示词'
  }, 1800)
}

onMounted(() => {
  const kit = useKit()
  here = location.href
  dark.value = document.documentElement.classList.contains('dark')

  // 先显示裁好的正文，再由完整字库补生字。
  if (import.meta.env.PROD) for (const f of ['serif', 'sans'])
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: withBase(`/fonts/rest/${f}/index.css`) }))

  const bars = $$('.wipe i')
  router.onBeforeRouteChange = async (href) => {
    menu.value.close()
    kit.lenis?.reset()
    if (kit.reduce) return
    const direct = new URL(href, location.href).hash
    await gsap.fromTo(bars, { scaleY: 0 }, {
      scaleY: 1, duration: direct ? .17 : .29, stagger: .014, ease: 'power3.inOut',
    })
  }
  router.onAfterRouteChange = async () => {
    await nextTick()
    menu.value.close()
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      land()
      gsap.set(bars, { scaleY: 0 })
    })
  }
  if (location.hash) nextTick(() => { frame = requestAnimationFrame(land) })
  addEventListener('popstate', travel, { capture: true })
  document.addEventListener('click', visit)
  document.addEventListener('click', copy)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  removeEventListener('popstate', travel, { capture: true })
  document.removeEventListener('click', visit)
  document.removeEventListener('click', copy)
  router.onBeforeRouteChange = router.onAfterRouteChange = undefined
})
</script>

<template>
  <div class="site vp-raw">
    <canvas id="light" aria-hidden="true" />
    <SiteMenu ref="menu" :dark="dark" @light="toggleLight" @replay="replay" />
    <div class="wipe" aria-hidden="true"><i v-for="n in 10" :key="n" /></div>
    <component :is="view" ref="content" :key="page.relativePath" />
    <SiteFooter />
  </div>
</template>
