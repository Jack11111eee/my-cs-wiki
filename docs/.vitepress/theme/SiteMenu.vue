<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData, useRouter, withBase } from 'vitepress'
import { MODULES, noteIndex } from './modules.js'
import { $$, useKit } from './motion.js'

const emit = defineEmits(['light', 'replay'])
defineProps({ dark: Boolean })
const { page } = useData()
const router = useRouter()
const here = computed(() => '/' + page.value.relativePath.replace(/(index)?\.md$/, ''))
const home = computed(() => !page.value.isNotFound && here.value === '/')
const entries = computed(() => noteIndex(page.value.frontmatter?.notes))
const current = ref(-1), local = ref(false), open = ref(false)
const title = computed(() => page.value.title)
const number = (n) => String(n).padStart(2, '0')
const position = computed(() => current.value < 0 ? '' : `${number(current.value + 1)} / ${number(entries.value.length)}`)
const trigger = ref(null), panel = ref(null), body = ref(null)

let lastY = 0, sections = [], observer, endTarget
const atEnd = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 2
// 按每条标题经过视口上方的位置更新目录。折叠旧稿和字体切换后也按实际位置判断。
function locate() {
  if (sections.length && atEnd()) {
    // 高屏上相邻的短条目可能停在同一处，优先保留刚点过的标题。
    const chosen = sections.indexOf(endTarget)
    current.value = chosen >= 0 ? chosen : sections.length - 1
    return
  }
  endTarget = null
  const line = Math.min(innerHeight * .32, 245)
  current.value = sections.findLastIndex((section) => section.getBoundingClientRect().top <= line)
}
function track(event) {
  const y = Math.max(0, scrollY), d = y - lastY
  if (event && Math.abs(d) < 5 && y > 5 && !atEnd()) return
  lastY = y
  if (sections.length) locate()
  const on = y > 24
  const root = document.documentElement
  root.classList.toggle('bar-away', !!event && on && d > 0 && !open.value)
  root.classList.toggle('bar-over', on)
}
function arrive(focus) {
  endTarget = focus?.closest('.note')
  track()
}
function readPage() {
  observer?.disconnect()
  sections = $$('.read .note')
  const article = document.querySelector('.read')
  if (article) observer?.observe(article)
  current.value = -1
  arrive()
}
watch(page, readPage, { flush: 'post' })
onMounted(() => {
  observer = new ResizeObserver(locate)
  readPage()
  addEventListener('scroll', track, { passive: true })
  addEventListener('resize', locate)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  removeEventListener('scroll', track)
  removeEventListener('resize', locate)
  close()
})

function revealItem() {
  const scroller = body.value
  const selected = scroller.querySelector('[aria-current]')
  scroller.scrollTop = 0
  if (selected) {
    const y = selected.getBoundingClientRect().top - scroller.getBoundingClientRect().top
    if (y + selected.offsetHeight > scroller.clientHeight) scroller.scrollTop = y - scroller.clientHeight * .4
  }
}
async function switchList(showNotes) {
  local.value = showNotes
  await nextTick()
  revealItem()
}
async function show() {
  if (!panel.value.showModal) return router.go(withBase('/#where'))
  locate()
  local.value = entries.value.length > 0
  open.value = true
  useKit().lenis?.stop()
  document.documentElement.classList.add('menu-open')
  await nextTick()
  panel.value.showModal()
  revealItem()
}
function close() {
  if (!open.value) return
  open.value = false
  panel.value.close()
  document.documentElement.classList.remove('menu-open')
  useKit().lenis?.start()
  trigger.value.focus({ preventScroll: true })
}
function replay() {
  close()
  emit('replay')
}
defineExpose({ close, arrive, currentHeading: () => sections[current.value]?.querySelector('h2') })
</script>

<template>
  <header class="bar">
    <a class="home" :href="withBase('/#home')">my-cs-wiki</a>
    <button ref="trigger" class="burger" type="button" aria-controls="menu" aria-haspopup="dialog"
      :aria-expanded="open" :aria-label="position ? `打开目录，${title}，第 ${current + 1} 条，共 ${entries.length} 条` : '打开目录'" @click="show">
      <span v-if="position" class="reading-position">{{ title }} <span>{{ position }}</span></span>
      <span v-else>目录</span>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M1 8h22M1 16h22" /></svg>
    </button>
  </header>
  <dialog id="menu" ref="panel" class="menu" aria-label="目录" @click.self="close" @cancel.prevent="close">
    <div class="menu-sheet">
      <header class="menu-head">
        <div v-if="entries.length" class="menu-switch">
          <button type="button" :aria-pressed="local" @click="switchList(true)">这组心得</button>
          <button type="button" :aria-pressed="!local" @click="switchList(false)">全站目录</button>
        </div>
        <button type="button" class="menu-close" aria-label="关闭目录" autofocus @click="close">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 4l16 16M4 20 20 4" /></svg>
        </button>
      </header>
      <div v-if="local" class="menu-title"><h2>{{ title }}</h2><span>{{ position || entries.length + ' 条' }}</span></div>
      <nav ref="body" class="menu-body" data-lenis-prevent :aria-label="local ? '这组心得' : '全站目录'">
        <ol v-if="local" class="menu-notes">
          <li v-for="(n, i) in entries" :key="n.id">
            <a :href="'#' + encodeURIComponent(n.id)" :aria-current="i === current ? 'location' : undefined">{{ n.title }}</a>
          </li>
        </ol>
        <ul v-else class="menu-site">
          <li><a :href="withBase('/#home')" :aria-current="home ? 'page' : undefined">首页</a></li>
          <li v-for="m in MODULES" :key="m.link">
            <a :href="withBase(m.link)" :aria-current="here === m.link && !page.isNotFound ? 'page' : undefined">{{ m.name }}</a>
          </li>
        </ul>
      </nav>
      <div class="menu-tools">
        <button type="button" class="lamp" @click="emit('light')">{{ dark ? '开灯' : '关灯' }}</button>
        <button v-if="home" type="button" class="replay" @click="replay">
          <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><path d="m10 8 6 4-6 4z" /></svg>
          重看开场
        </button>
      </div>
    </div>
  </dialog>
</template>
