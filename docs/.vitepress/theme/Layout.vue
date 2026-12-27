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

// 每次访问分别记录。连续两次从「全部目录」进入笔记，展开的组可以不同。
const visits = new Map()
const readingPoints = () => $$('main a[href], main summary, .note h2')
let here, serial = Date.now(), traveling = false, frame
function push(href) {
  if (new URL(href, location.href).href === location.href) return
  history.replaceState({ ...history.state, reading: here, scrollPosition: scrollY }, '')
  history.pushState({ reading: ++serial }, '', href)
}
function remember(link = document.activeElement) {
  if (!here) return
  const point = link?.closest('main a[href], main summary') ?? menu.value.currentHeading()
  const rect = point?.getBoundingClientRect()
  const visible = rect?.height && rect.bottom > 0 && rect.top < innerHeight
  visits.set(here, {
    y: scrollY, folds: $$('main details').map((item) => item.open),
    index: visible ? readingPoints().indexOf(point) : -1,
    top: visible ? rect.top / innerHeight : 0,
  })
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
function land() {
  here = history.state?.reading ?? location.href
  const previous = traveling && visits.get(here)
  const saved = traveling ? previous?.y ?? history.state?.scrollPosition : null
  traveling = false
  const main = $('main')
  const to = destination(location.hash)
  let focus = to, y = saved
  if (previous) {
    // 先还原折叠高度。宽窄屏的导语和目录高度不同，按原链接的相对位置校正。
    main.classList.add('restoring')
    $$('main details').forEach((item, i) => { item.open = !!previous.folds[i] })
    focus = readingPoints()[previous.index]
    const box = focus?.getBoundingClientRect()
    if (box?.height) {
      const top = Math.max(80, Math.min(previous.top * innerHeight, innerHeight - box.height - 8))
      y = scrollY + box.top - top
    } else focus = null
  } else if (to) {
    const offset = parseFloat(getComputedStyle(to).scrollMarginTop) || 0
    y ??= to.getBoundingClientRect().top + scrollY - offset
    if (to.matches('.note')) focus = $('h2', to)
    else if (to.id === 'why') focus = $('#why-title')
  }
  useKit().goTo(Math.max(0, y ?? 0), true)
  main.classList.remove('restoring')
  menu.value.arrive(focus)
  if (saved != null && !focus) {
    focus = $$('.note h2, #where, #why-title').findLast((h) => h.getBoundingClientRect().top < innerHeight * .4)
  }
  focus ??= main
  focus.focus({ preventScroll: true })
}

function jump(hash, search = '') {
  push(location.pathname + search + hash)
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
  here = history.state?.reading ?? location.href
  dark.value = document.documentElement.classList.contains('dark')

  // 先显示裁好的正文，再由完整字库补生字。
  if (import.meta.env.PROD) for (const f of ['serif', 'sans'])
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: withBase(`/fonts/rest/${f}/index.css`) }))

  const wipe = $('.wipe')
  router.onBeforeRouteChange = async (href) => {
    menu.value.close()
    kit.lenis?.reset()
    if (!kit.reduce) {
      const direct = new URL(href, location.href).hash
      await gsap.to(wipe, { opacity: 1, duration: direct ? .12 : .18, ease: 'sine.inOut', overwrite: true })
    }
    // 这里拿到的是 VitePress 规范化后的地址。先写入阅读记录，路由就不会再另推一条。
    push(href)
  }
  router.onAfterRouteChange = async () => {
    await nextTick()
    menu.value.close()
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      land()
      gsap.to(wipe, { opacity: 0, duration: kit.reduce ? 0 : .22, ease: 'sine.out', overwrite: true })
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
    <div class="wipe" aria-hidden="true" />
    <component :is="view" ref="content" :key="page.relativePath" />
    <SiteFooter />
  </div>
</template>
