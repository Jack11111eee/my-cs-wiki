<script setup>
/* 贡献图。数据只有 contrib-data.js 里那一份每日数组（scripts/fetch-contrib.mjs 每天重新生成），
   窗口、刻度、文案里的数字都在这里推，不写死。墨色是数据，琥珀色只标最忙的那一天。
   入场动画沿用旧版：滚到眼前才播，点一下重播；点弹出来，文字淡入，先后按日期排。 */
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { CONTRIB } from './contrib-data.js'

const DAYS = CONTRIB.days, N = DAYS.length, BASE = Date.parse(CONTRIB.start + 'T00:00:00Z')
const at = (i) => new Date(BASE + i * 864e5)
const WEEK = '日一二三四五六'
const md = (i) => `${at(i).getUTCMonth() + 1} 月 ${at(i).getUTCDate()} 日`
const MAX = Math.max(...DAYS), PEAK = DAYS.indexOf(MAX)

const narrow = ref(false)
let mq
const sync = () => { narrow.value = mq.matches }
const box = ref(null)
let io
const play = (el) => { el.classList.remove('play'); el.getBoundingClientRect(); el.classList.add('play') }
const late = (s) => ({ animationDelay: `${s.toFixed(3)}s` })
onMounted(() => {
  mq = matchMedia('(max-width: 700px)'); sync(); mq.addEventListener('change', sync)
  io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); play(e.target) } }), { threshold: 0.3 })
  box.value.querySelectorAll('.anim').forEach((el) => io.observe(el))
})
onBeforeUnmount(() => { mq?.removeEventListener('change', sync); io?.disconnect() })

/* ---------- 一年：一天一个点，面积就是次数。窄屏把一年折成左右两半，竖着排 ---------- */
const year = computed(() => {
  const C = 20, row0 = (at(0).getUTCDay() + 6) % 7, weeks = Math.ceil((N + row0) / 7), half = Math.ceil(weeks / 2)
  const pos = (i) => {
    const w = Math.floor((i + row0) / 7), d = (i + row0) % 7
    return narrow.value
      ? { x: 34 + Math.floor(w / half) * (7 * C + 44) + d * C, y: 14 + (w % half) * C }
      : { x: 34 + w * C, y: 40 + d * C }
  }
  const dots = DAYS.map((v, i) => ({ i, v, ...pos(i), t: Math.floor((i + row0) / 7) * 0.012 + ((i + row0) % 7) * 0.004, r: v ? 1.8 + Math.sqrt(v / MAX) * 7.4 : 1 }))
  const months = []
  for (let i = 0; i < N; i++) {
    if (at(i).getUTCDate() !== 1) continue
    const p = pos(i), first = pos(Math.max(0, i - ((i + row0) % 7)))
    months.push({ t: `${at(i).getUTCMonth() + 1} 月`, ...(narrow.value ? { x: first.x - 14, y: p.y + 4, a: 'end' } : { x: p.x, y: 14, a: 'middle' }) })
  }
  const box = narrow.value ? [2 * 7 * C + 88, half * C + 14] : [weeks * C + 44, 7 * C + 44]
  return { dots, months, box, C }
})

/* ---------- 最近九十天：一天一根 ---------- */
const LEN = 90, FROM = N - LEN
const ninety = computed(() => {
  const S = narrow.value ? 4 : 12, x0 = 44, H = narrow.value ? 220 : 300, top = 30
  const last = DAYS.slice(FROM), max = Math.max(...last, 1), peak = last.indexOf(max)
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => max / s <= 4)
  const y = (v) => top + (H - top) * (1 - v / max)
  const ticks = []
  for (let v = 0; v <= max; v += step) ticks.push({ v, y: y(v) })
  const bars = last.map((v, k) => ({ k, i: FROM + k, v, x: x0 + k * S, y: y(v), h: H - y(v) }))
  const months = bars.filter((b) => at(b.i).getUTCDate() === 1).map((b) => ({ t: `${at(b.i).getUTCMonth() + 1} 月`, x: b.x + S / 2 }))
  return { bars, ticks, months, peak, max, S, H, top, x0, W: x0 + LEN * S + 6 }
})

/* ---------- 忙的程度：达到这个次数的天数 ---------- */
const levels = [['全部', 0], ['有动静', 1], ['5 次以上', 5], ['20 次以上', 20], ['60 次以上', 60]]
  .map(([t, min]) => ({ t, n: DAYS.filter((v) => v >= min).length }))

/* ---------- 数据表：图上能悬停看到的，这里都能查到 ---------- */
const rows = DAYS.map((v, i) => ({ v, i })).filter((d) => d.v).reverse()

const tip = reactive({ on: false, x: 0, y: 0, n: '', t: '' })
const show = (e, i) => Object.assign(tip, { on: true, x: Math.min(e.clientX + 14, innerWidth - 190), y: Math.max(e.clientY - 62, 8), n: `${DAYS[i]} 次`, t: `${md(i)} 周${WEEK[at(i).getUTCDay()]}`, i })
const hide = () => { tip.on = false; tip.i = -1 }
</script>

<template>
  <div ref="box" class="charts" @pointerleave="hide">
    <section class="chart">
      <h2>这一年</h2>
      <p>一天一个点，点越大，那天越忙。琥珀色是最忙的一天：{{ md(PEAK) }}，{{ MAX }} 次。</p>
      <svg class="anim" @click="play($event.currentTarget)" :viewBox="`0 0 ${year.box[0]} ${year.box[1]}`" role="img" :aria-label="`最近一年每天的贡献次数，共 ${CONTRIB.total} 次，最忙的一天是 ${md(PEAK)}，${MAX} 次`" @pointerleave="hide">
        <text v-for="(m, k) in year.months" :key="'m' + k" class="fade" :style="late(k * 0.03)" :x="m.x" :y="m.y" :text-anchor="m.a">{{ m.t }}</text>
        <template v-if="!narrow"><text v-for="(d, k) in ['一', '三', '五', '日']" :key="d" class="fade" :style="late(k * 0.04)" x="14" :y="44 + k * 2 * year.C" text-anchor="middle">{{ d }}</text></template>
        <circle v-for="d in year.dots" :key="d.i" :cx="d.x" :cy="d.y" :r="d.r" class="pop" :style="late(d.t)" :class="{ quiet: !d.v, peak: d.i === PEAK, hot: tip.i === d.i }" />
        <rect v-for="d in year.dots" :key="'h' + d.i" class="hit" :x="d.x - year.C / 2" :y="d.y - year.C / 2" :width="year.C" :height="year.C" @pointermove="show($event, d.i)" />
      </svg>
    </section>

    <section class="chart">
      <h2>最近九十天</h2>
      <p>{{ md(FROM) }}到 {{ md(N - 1) }}，每天的次数。</p>
      <svg class="anim" @click="play($event.currentTarget)" :viewBox="`0 0 ${ninety.W} ${ninety.H + 30}`" role="img" :aria-label="`最近九十天每天的贡献次数，最高 ${ninety.max} 次`" @pointerleave="hide">
        <g v-for="t in ninety.ticks" :key="t.v" class="fade"><line :x1="ninety.x0" :x2="ninety.W" :y1="t.y" :y2="t.y" /><text :x="ninety.x0 - 10" :y="t.y + 4" text-anchor="end">{{ t.v }}</text></g>
        <text v-for="m in ninety.months" :key="m.x" class="fade" :x="m.x" :y="ninety.H + 24" text-anchor="middle">{{ m.t }}</text>
        <template v-for="b in ninety.bars" :key="b.k">
          <rect v-if="b.v" class="bar-day rise" :style="late(0.3 + b.k * 0.008)" :class="{ peak: b.i === PEAK, hot: tip.i === b.i }" :x="b.x + ninety.S * 0.22" :y="b.y" :width="ninety.S * 0.56" :height="b.h" />
          <rect class="hit" :x="b.x" :y="ninety.top" :width="ninety.S" :height="ninety.H - ninety.top" @pointermove="show($event, b.i)" />
        </template>
        <text class="num fade" :style="late(0.9 + ninety.peak * 0.004)" :x="Math.min(ninety.bars[ninety.peak].x + ninety.S / 2, ninety.W - 16)" :y="ninety.top - 10" text-anchor="middle">{{ ninety.max }}</text>
      </svg>
    </section>

    <section class="chart">
      <h2>忙的日子有多少</h2>
      <p>{{ N }} 天里，一天达到这个次数的有几天。</p>
      <ul class="levels anim" @click="play($event.currentTarget)">
        <li v-for="(l, k) in levels" :key="l.t"><span class="fade" :style="late(k * 0.12)">{{ l.t }}</span><i class="draw" :style="{ width: `max(2px, calc((100% - 11em) * ${l.n / N}))`, ...late(k * 0.12) }" /><b class="fade" :style="late(0.4 + k * 0.12)">{{ l.n }} 天</b></li>
      </ul>
    </section>

    <div class="old">
      <details>
        <summary>每天的数字</summary>
        <div class="table">
          <table>
            <thead><tr><th scope="col">日期</th><th scope="col">次数</th></tr></thead>
            <tbody><tr v-for="d in rows" :key="d.i"><td>{{ at(d.i).toISOString().slice(0, 10) }}</td><td>{{ d.v }}</td></tr></tbody>
          </table>
        </div>
      </details>
    </div>
    <p class="stamp">每天自动更新，最近一次抓取于 {{ CONTRIB.fetchedAt }}</p>
    <div class="tip" :class="{ on: tip.on }" :style="{ transform: `translate(${tip.x}px, ${tip.y}px)` }" aria-hidden="true"><b>{{ tip.n }}</b><span>{{ tip.t }}</span></div>
  </div>
</template>
