<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { useKit } from '../motion.js'
import { atRest, createPlayer } from './player.js'
import './prologue.css'

const emit = defineEmits(['reveal'])
const theatre = ref(null), stage = ref(null)
const state = reactive({ shot: 'approach', sun: 'day', covered: false, loading: false, muted: false, paused: false })
const exit = ref('')
const hidden = ref(false)
const immersive = computed(() => !state.paused && (hidden.value || state.covered))
// 片头和熄灯后的各个机位同属待机。亮灯后的怠速仍属点火，只有再次操作才发车。
const standby = { phase: 'standby', status: '待机，等待点火' }
const shots = {
  approach: standby,
  scenic: standby,
  ignition: { phase: 'ignition', status: '正在点火' },
  idle: { phase: 'ignition', status: '已点火，等待发车' },
  launch: { phase: 'launch', status: '正在发车' }
}
const current = computed(() => shots[state.shot])
const waiting = computed(() => atRest(state.shot))
const started = computed(() => state.shot === 'idle' || state.shot === 'launch')
const action = computed(() => state.paused ? '继续播放' : started.value ? '发车' : '点火')
const legend = computed(() => state.paused ? 'RESUME' : started.value ? 'LAUNCH' : 'IGNITION')
const lightLabel = computed(() => state.sun === 'day' ? '切换到夜晚' : '切换到白天')
const audioLabel = computed(() => state.muted ? '开启声音' : '关闭声音')
const pauseLabel = computed(() => state.paused ? '继续播放' : '暂停播放')
let player, closing, hideTimer, keyboard = false

function hideControls() {
  clearTimeout(hideTimer)
  hideTimer = null
  hidden.value = true
}

function scheduleHide() {
  // 等首帧就绪再计时。解码器短暂等帧时，保留上次交互设定的隐藏时间。
  if (hideTimer || keyboard || immersive.value || state.paused || state.loading || exit.value) return
  hideTimer = setTimeout(hideControls, 4000)
}

function showControls() {
  clearTimeout(hideTimer)
  hideTimer = null
  hidden.value = false
  scheduleHide()
}

// 净屏时只让 dialog 接到轻触，直到 click 才恢复按钮，避免同一次手势预热声音或点火。
function pointer(event) {
  if (event.type === 'pointermove' && (event.pointerType !== 'mouse' || event.buttons)) return
  if (event.type === 'pointerdown' && immersive.value) return
  keyboard = false
  showControls()
}

watch(() => state.loading, scheduleHide)
// 只在操作状态切换时更新提示。推近和山口待机都能点火，换镜不唤醒界面。
watch([waiting, () => state.paused], ([ready, paused]) => {
  if (paused || ready) showControls()
  else hideControls()
})

function open() {
  const dialog = theatre.value
  if (dialog.open || !dialog.showModal) return
  const { freezeScroll, light, goTo } = useKit()
  goTo(0, true)
  exit.value = ''
  keyboard = false
  state.paused = false
  state.covered = false
  state.shot = 'approach'
  document.documentElement.classList.add('screening')
  freezeScroll(true)
  light.suspend?.(true)
  dialog.showModal()
  player = createPlayer(stage.value, withBase('/prologue/'), state, leave)
  showControls()
}

function close() {
  clearTimeout(closing)
  clearTimeout(hideTimer)
  if (!player && !theatre.value?.open) return
  player?.dispose()
  player = null
  if (theatre.value?.open) theatre.value.close()
  document.documentElement.classList.remove('screening')
  const { freezeScroll, light } = useKit()
  light.suspend?.(false)
  freezeScroll(false)
}

// 浏览器直接关闭对话框时也要释放声音和预载的镜头。忽略重播后才到达的旧事件。
function nativeClose() {
  if (!player || theatre.value?.open) return
  if (!exit.value) {
    exit.value = 'skipped'
    emit('reveal')
  }
  close()
}

function leave(finished) {
  if (exit.value) return
  clearTimeout(hideTimer)
  exit.value = finished ? 'arrived' : 'skipped'
  player?.stop()
  useKit().light.suspend?.(false)
  emit('reveal')
  closing = setTimeout(close, useKit().reduce ? 0 : finished ? 750 : 240)
}

function activate(event) {
  // 首屏的 autofocus 不算键盘导航。按 Tab 后让焦点一直可见，直到指针接手。
  if (event.key === 'Tab') {
    keyboard = true
    showControls()
    return
  }
  if (event.key !== 'Enter' && event.key !== ' ') return
  if (event.repeat) return event.preventDefault()
  showControls()
  // WebKit 鼠标点击后可能把焦点留在 dialog，只有这种情况才代为处理按键。
  if (event.target !== theatre.value) return
  event.preventDefault()
  player?.advance()
}

onMounted(() => {
  const root = document.documentElement
  if (!root.dataset.intro) return
  state.sun = root.dataset.intro
  delete root.dataset.intro
  root.style.removeProperty('--alpine-poster')
  open()
})
onBeforeUnmount(close)
defineExpose({ open })
</script>

<template>
  <dialog ref="theatre" class="alpine" aria-label="比特碎金笺 · 阿尔卑斯山开场影片"
    :data-phase="current.phase" :data-shot="state.shot" :data-sun="state.sun"
    :class="[exit, { immersive, rolling: !waiting, paused: state.paused, loading: state.loading }]"
    @pointermove="pointer" @pointerdown="pointer" @click.self="pointer"
    @keydown="activate" @cancel.prevent="leave(false)" @close="nativeClose">
    <div ref="stage" class="alpine-screen" aria-hidden="true" />
    <div class="alpine-shade" />
    <button class="alpine-start" type="button" autofocus :tabindex="waiting || state.paused ? 0 : -1"
      :aria-disabled="!waiting && !state.paused" :aria-label="waiting || state.paused ? action : current.status"
      @pointerdown.left="player?.prime()" @click="player?.advance()">
      <span class="alpine-action">
        <span class="alpine-dial" aria-hidden="true">
          <svg viewBox="0 0 80 80" fill="none" class="alpine-scale">
            <circle cx="40" cy="40" r="37" stroke="currentColor" stroke-width="3.3" pathLength="60" stroke-dasharray=".19 .81" />
            <path d="M40 3a37 37 0 0 1 32 18.5" stroke="#ffcf86" stroke-width="4"/>
          </svg>
          <svg viewBox="0 0 24 24" fill="none" class="alpine-glyph" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">
            <path v-if="state.paused" d="M7 4v16l13-8z"/>
            <path v-else-if="started" d="m5 5 7 7-7 7m8-14 7 7-7 7"/>
            <path v-else d="M12 2.4v9.4M6.5 5.7a8.6 8.6 0 1 0 11 0"/>
          </svg>
        </span>
        <span class="alpine-label"><small>{{ legend }}</small>{{ action }}</span>
      </span>
    </button>
    <div class="alpine-signature" aria-hidden="true">
      <svg viewBox="0 0 58 36" fill="none">
        <circle v-if="state.sun === 'day'" cx="42" cy="11.5" r="7.2" fill="#ffd28a" />
        <path v-else d="M48.8 12.4A7.2 7.2 0 0 1 40 3.6a7.3 7.3 0 1 0 8.8 8.8Z" fill="#fde8c4"/>
        <g stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <path d="m1 31 16-19 5 5L31 4l24 27M12 31l10-14 8 9 5-6 9 11"/>
          <path d="m25.5 12 4 1 2-3 6.5 8.6M14 21l3-3 1.2 1.3"/>
        </g>
      </svg>
      <div>比特碎金笺<small>NILTIMEO</small></div>
    </div>
    <div class="alpine-controls">
      <button v-if="waiting" type="button" tabindex="0" :aria-label="lightLabel" :title="lightLabel" @click="player?.toggleSun()">
        <svg v-if="state.sun === 'day'" viewBox="0 0 24 24"><path d="M21 14.2A9.3 9.3 0 0 1 9.8 3a9.3 9.3 0 1 0 11.2 11.2Z"/><path d="M17.5 3v5M15 5.5h5"/></svg>
        <svg v-else viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.3 2.3m11.4 11.4L20 20M4 20l2.3-2.3M17.7 6.3 20 4"/></svg>
      </button>
      <button type="button" tabindex="0" :aria-label="audioLabel" :title="audioLabel" @click="player?.toggleSound()">
        <svg viewBox="0 0 24 24"><path d="M2 9h4l5-4v14l-5-4H2Z"/>
          <path v-if="state.muted" d="m16 9 6 6m-6 0 6-6"/>
          <path v-else d="M15.5 8a5.6 5.6 0 0 1 0 8m3-11a9.85 9.85 0 0 1 0 14"/>
        </svg>
      </button>
      <button type="button" tabindex="0" :aria-label="pauseLabel" :title="pauseLabel" @click="player?.togglePause()">
        <svg viewBox="0 0 24 24"><path v-if="state.paused" d="M7 4v16l13-8z"/><path v-else d="M8 5v14m8-14v14" stroke-width="2.8"/></svg>
      </button>
      <button type="button" tabindex="0" class="alpine-skip" aria-label="跳过开场，进入首页" @click="leave(false)">
        跳过 <svg viewBox="0 0 24 24"><path d="M3 12h17m-6.5-6.5L20 12l-6.5 6.5"/></svg>
      </button>
    </div>
    <div class="alpine-caption" aria-hidden="true">
      <div class="alpine-place" lang="it">Dolomiti</div>
      <div class="alpine-car"><i></i>BMW M4 GT3</div>
    </div>
    <div class="alpine-loading" aria-hidden="true" />
    <div class="sr" role="status">{{ state.paused ? '已暂停' : current.status }}</div>
  </dialog>
</template>
