import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { startLight } from './light.js'

export { gsap, ScrollTrigger }
export const $ = (s, r = document) => r.querySelector(s)
export const $$ = (s, r = document) => [...r.querySelectorAll(s)]

/* 影子浓淡，阅读页更淡 */
export const SHADE = { home: 0.115, page: 0.08 }

/* 首页文字正从顶栏底下经过时收起顶栏。 */
export const hero = { reading: null }

/* 只在浏览器里、只建一次。页面组件比外层布局先挂载，所以谁先用到谁来建 */
let kit
export function useKit() {
  if (kit) return kit
  gsap.registerPlugin(ScrollTrigger)
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  const light = startLight($('#light'), preference)
  light.dark = +document.documentElement.classList.contains('dark')
  const lenis = preference.matches ? null : new Lenis({ lerp: 0.13 })
  const tick = (t) => lenis.raf(t * 1000)
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
  }
  const freezeScroll = (pause) => {
    if (!lenis) return
    if (pause) { lenis.stop(); gsap.ticker.remove(tick) }
    else { gsap.ticker.add(tick); lenis.start() }
  }
  const goTo = (y, now) => {
    if (!lenis) { scrollTo(0, y); return }
    if (now) lenis.reset()
    lenis.resize()                                     // 刚换过页时它还记着上一页的长度，会把目标截短
    lenis.scrollTo(y, now ? { immediate: true, force: true } : { duration: 1.2 })
  }
  return (kit = { get reduce() { return preference.matches }, light, lenis, goTo, freezeScroll })
}

/* ---------- 条状刷新：全站共用的出现方式 ---------- */
export function slat(el, p, n) {
  el.style.visibility = p <= 0 ? 'hidden' : ''
  if (p <= 0 || p >= 1) { el.style.maskImage = ''; return }
  const lag = 0.7, stops = []
  for (let i = 0; i < n; i++) {
    const q = Math.min(1, Math.max(0, p * (1 + lag) - (lag * i) / (n - 1 || 1)))
    const a = (i / n) * 100, b = a + (q / n) * 100, c = ((i + 1) / n) * 100
    stops.push(`#000 ${a}% ${b}%`, `transparent ${b}% ${c}%`)
  }
  el.style.maskImage = `linear-gradient(${stops.join(',')})`
}
export function refresh(el, { n = 7, ...o } = {}) {
  const s = { p: 0 }
  slat(el, 0, n)
  return gsap.to(s, { p: 1, duration: 1.1, ease: 'power2.inOut', ...o, onUpdate: () => slat(el, s.p, n) })
}
/* 滚到眼前才刷出来，只刷一次 */
export function refreshOnView(el, o, start = 'top 90%') {
  const tw = refresh(el, { ...o, paused: true })
  ScrollTrigger.create({ trigger: el, start, once: true, onEnter: () => tw.play() })
}

/* 满幅大标题：量出一行字实际有几个字宽，字号由 CSS 按它算 */
export function fitTitle(h1) {
  const range = document.createRange()
  range.selectNodeContents(h1)
  const n = range.getBoundingClientRect().width / parseFloat(getComputedStyle(h1).fontSize)
  if (n) h1.style.setProperty('--n', (n + 0.03).toFixed(3))
}
