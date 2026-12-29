<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { useKit } from '../motion.js'
import { atRest, createPlayer } from './player.js'
import './prologue.css'

const emit = defineEmits(['reveal'])
const theatre = ref(null), stage = ref(null), start = ref(null)
const state = reactive({
  shot: 'approach', sun: 'day', twilight: '', lampFrame: 0,
  covered: false, loading: false, muted: false, paused: false
})
const exit = ref('')
const hidden = ref(false), keyboard = ref(false), striking = ref(false)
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
// 原片从第 0 帧计。两道日行灯与两个透镜各相隔一帧，切到全车时收光。
const closeup = computed(() => state.shot === 'ignition')
const eyeStyle = computed(() => {
  if (!closeup.value) return
  const frame = state.lampFrame
  const glint = Math.max(0, Math.min(1, (18 - frame) / 3))
  return {
    '--intensity': frame < 4 ? .46 : Math.min(1, (19 - frame) / 4),
    '--inner': frame >= 13 ? glint : 0,
    '--outer': frame >= 14 ? glint : 0
  }
})
const action = computed(() => state.paused ? '继续播放' : started.value ? '发车' : '点火')
const lightLabel = computed(() => state.sun === 'day' ? '切换到夜晚' : '切换到白天')
const audioLabel = computed(() => state.muted ? '开启声音' : '关闭声音')
const pauseLabel = computed(() => state.paused ? '继续播放' : '暂停播放')
let player, closing, hideTimer, keyTimer

function hideControls() {
  clearTimeout(hideTimer)
  hideTimer = null
  // 按住主键时保留控件，松手仍能收到这次点击。
  if (waiting.value && start.value?.matches(':active')) return scheduleHide()
  hidden.value = true
}

function scheduleHide() {
  // 等首帧就绪再计时。解码器短暂等帧时，保留上次交互设定的隐藏时间。
  if (hideTimer || keyboard.value || immersive.value || state.paused || state.loading || exit.value) return
  hideTimer = setTimeout(hideControls, 4000)
}

function showControls() {
  striking.value = false
  clearTimeout(hideTimer)
  hideTimer = null
  hidden.value = false
  scheduleHide()
}

// 净屏时只让 dialog 接到轻触，直到 click 才恢复按钮，避免同一次手势预热声音或点火。
function pointer(event) {
  if (event.type === 'pointermove' && (event.pointerType !== 'mouse' || event.buttons)) return
  if (event.type === 'pointerdown' && immersive.value) return
  keyboard.value = false
  showControls()
}

watch(() => state.loading, scheduleHide)
// 只在操作状态切换时更新提示。推近和山口待机都能点火，换镜不唤醒界面。
watch([waiting, () => state.paused], ([ready, paused], [wasReady]) => {
  if (paused || ready) return showControls()
  // 先在原位淡出文字与图标，亮灯节奏独立跟随视频。
  if (wasReady && !useKit().reduce) {
    striking.value = true
    clearTimeout(keyTimer)
    keyTimer = setTimeout(() => { striking.value = false }, 260)
  }
  hideControls()
})

function open() {
  const dialog = theatre.value
  if (dialog.open || !dialog.showModal) return
  const { freezeScroll, light, goTo } = useKit()
  goTo(0, true)
  exit.value = ''
  keyboard.value = false
  state.paused = false
  state.covered = false
  state.shot = 'approach'
  state.twilight = ''
  state.lampFrame = 0
  document.documentElement.classList.add('screening')
  freezeScroll(true)
  light.suspend?.(true)
  dialog.showModal()
  player = createPlayer(stage.value, withBase('/prologue/'), state, leave)
  showControls()
}

function close() {
  clearTimeout(keyTimer)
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
    keyboard.value = true
    showControls()
    return
  }
  if (event.key !== 'Enter' && event.key !== ' ') return
  if (event.repeat) return event.preventDefault()
  // 净屏前鼠标可能把焦点留在静音、暂停等按钮上。此时按键应作用于影片。
  const wake = immersive.value
  showControls()
  if (wake) start.value.focus({ preventScroll: true })
  else if (event.target !== theatre.value) return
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
  <dialog ref="theatre" class="alpine" aria-label="BMW M4 GT3 开场影片"
    :data-phase="current.phase" :data-shot="state.shot" :data-sun="state.sun"
    :class="[exit, {
      immersive, keyboard, striking, lighting: closeup && !state.paused,
      rolling: !waiting, paused: state.paused, loading: state.loading
    }]"
    @pointermove="pointer" @pointerdown="pointer" @click.self="pointer"
    @keydown="activate" @cancel.prevent="leave(false)" @close="nativeClose">
    <div ref="stage" class="alpine-screen" :data-light="state.twilight" aria-hidden="true" />
    <div class="alpine-shade" :class="{ backlight: closeup && state.lampFrame < 15 }" />
    <div class="alpine-controls">
      <!-- 显式加入 Tab 顺序，兼容默认跳过普通按钮的 macOS WebKit。 -->
      <button v-if="waiting || striking" :disabled="!waiting" class="alpine-tool" type="button" tabindex="0" :aria-label="lightLabel" @click="player?.toggleSun()">
        <svg v-if="state.sun === 'day'" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20.6 14A8.9 8.9 0 0 1 10 3.4 8.9 8.9 0 1 0 20.6 14Z"/>
        </svg>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4.4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>
        </svg>
      </button>
      <button class="alpine-tool" type="button" tabindex="0" :aria-label="audioLabel" @click="player?.toggleSound()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-if="state.muted" d="M3 10v4M7.5 6v7m4.5-10v5m0 8v5m4.5-10v6M21 10v4M3 21 21 3"/>
          <path v-else d="M3 10v4m4.5-8v12M12 3v18m4.5-14v10M21 10v4"/>
        </svg>
      </button>
      <button ref="start" class="alpine-start" type="button" autofocus :tabindex="waiting ? 0 : -1"
        :aria-disabled="!waiting && !state.paused" :aria-label="waiting || state.paused ? action : current.status"
        @pointerdown.left="player?.prime()" @click="player?.advance()">
        <span class="alpine-action" aria-hidden="true">{{ state.paused ? '已暂停' : action }}</span>
      </button>
      <button class="alpine-tool" type="button" tabindex="0" :aria-label="pauseLabel" @click="player?.togglePause()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-if="state.paused" d="M6.5 4.5v15L19 12Z"/>
          <path v-else d="M8.5 5v14m7-14v14" stroke-width="2.25"/>
        </svg>
      </button>
      <button class="alpine-tool alpine-skip" type="button" tabindex="0" aria-label="跳过开场，进入首页" @click="leave(false)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5v13l9-6.5zM18.5 5.5v13"/></svg>
      </button>
    </div>
    <!-- 灯带只负责显示，始终与中央按钮对齐。操作层收起后仍可跟随影片亮灯。 -->
    <div class="alpine-eyes" aria-hidden="true" :class="{ awake: closeup && state.lampFrame >= 4 }" :style="eyeStyle">
      <svg v-for="side in 2" :key="side" viewBox="0 0 60 20">
        <g :data-lit="started || (closeup && state.lampFrame >= 5)">
          <path d="M1 1 9.8 11Q12 13.5 16 13.5H24L26 16H14Q10.5 16 8 13Z"/>
          <circle cx="15" cy="7.8" r="2.1"/>
        </g>
        <g :data-lit="started || (closeup && state.lampFrame >= 4)">
          <path d="M18 3 27 12Q28.6 13.5 32 13.5L59 14.6 52 16H30Q26 16 24 13Z"/>
          <circle cx="35" cy="7.8" r="2.35"/>
        </g>
      </svg>
    </div>
    <div class="alpine-loading" aria-hidden="true" />
    <div class="sr" role="status">{{ state.paused ? '已暂停' : current.status }}</div>
  </dialog>
</template>
