import { createSound } from './sound.js'

const next = { orbit: 'ignition', ignition: 'idle', idle: 'launch' }
export const atRest = (shot) => shot === 'orbit' || shot === 'idle'

// 只看本页已下载的资源，不额外测速。部分浏览器不报告网速，或沿用很久前的估计。
function preferCompact(fallback) {
  if (navigator.connection?.saveData) return true
  let fastest = 0, bytes = 0, first = Infinity, last = 0
  for (const r of performance.getEntriesByType('resource')) {
    if (!r.name.startsWith(location.origin + '/') || !r.responseStart || r.transferSize < 32768) continue
    const mbps = r.encodedBodySize * .008 / Math.max(1, r.responseEnd - r.responseStart)
    fastest = Math.max(fastest, mbps)
    bytes += r.encodedBodySize
    first = Math.min(first, r.responseStart)
    last = Math.max(last, r.responseEnd)
  }
  // 字体和脚本常常并行传输，单个请求只分到一部分带宽。
  const throughput = Math.max(fastest, bytes * .008 / Math.max(1, last - first))
  if (throughput > 7) return false
  if (throughput > 0 && throughput < 3.5) return true
  return fallback
}

// 等待下一段解码时保留上一帧。浏览器只需要播放一条静音视频，音效跟随播放时间。
export function createPlayer(stage, base, state, leave) {
  const smallPoster = document.documentElement.hasAttribute('data-compact-intro')
  const compact = preferCompact(smallPoster)
  const sound = createSound(compact)
  const events = new AbortController()
  const { signal } = events
  // 环拍留有足够的横向空间，横放的平板可直接用宽幅画面。首屏海报见 config.mts。
  const wideOrbit = matchMedia('(min-aspect-ratio: 5/4)')
  const wide = matchMedia('(min-aspect-ratio: 3/2)')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let active, visible, queued, timer
  let hidden = document.hidden, needsAudio = true
  const stopped = () => hidden || state.paused || signal.aborted
  function path(shot) {
    // 海报始终复用首屏请求，实际视频按测得的速度选一套。
    const small = shot === 'poster' ? smallPoster : compact
    const framing = shot === 'orbit' || shot === 'poster' ? wideOrbit : wide
    return base + (small ? 'compact/' : '') + (framing.matches ? 'wide/' : 'tall/') + state.sun + '/' + shot
  }

  function prepare(shot) {
    const video = document.createElement('video')
    video.muted = video.defaultMuted = video.playsInline = true
    video.disablePictureInPicture = video.disableRemotePlayback = true
    video.dataset.shot = shot
    video.loop = atRest(shot)
    video.preload = 'auto'
    video.src = path(shot) + '.mp4'
    return video
  }

  function release(video) {
    if (!video) return
    video.oncanplay = video.onplaying = video.onended = video.onerror = video.onwaiting = null
    video.onloadedmetadata = video.onseeked = video.ontimeupdate = video.onprogress = null
    video.pause()
    video.removeAttribute('src')
    video.load()
    video.remove()
  }

  function buffer(loading) {
    clearTimeout(timer)
    state.loading = loading
    if (loading && !stopped()) timer = setTimeout(() => leave(false), 12000)
  }

  function sync() {
    if (!state.muted && active === visible && !stopped()) {
      needsAudio = false
      const video = active
      sound.sync(state.shot, () => video.currentTime)
    }
  }

  function quiet() {
    needsAudio = true
    sound.stop()
  }

  function pause() {
    active?.pause()
    if (visible !== active) visible?.pause()
    quiet()
    clearTimeout(timer)
  }

  function play() {
    if (stopped()) return
    const video = active
    if (video.error) return leave(false)
    if (!video.paused && video.readyState >= 3) return
    buffer(true)
    video.play().catch((error) => {
      if (video !== active || signal.aborted || stopped()) return
      if (error.name === 'AbortError' && !video.paused) return
      if (error.name !== 'NotAllowedError') return leave(false)
      // 低电量模式等环境可能拦下自动播放，此时保留海报，等一次手势。
      state.paused = true
      pause()
      buffer(false)
    })
  }

  function cue(shot) {
    const oldShot = state.shot
    const same = visible?.dataset.shot === shot
    const url = path(shot)
    if (active && active !== visible) release(active)
    // 转屏时让点火和加速的声音跟着画面停下，等新机位就绪再从原处接上。
    if (same && !atRest(shot)) quiet()
    if (queued && !queued.src.endsWith(url + '.mp4')) {
      release(queued)
      queued = null
    }
    const video = active = queued || prepare(shot)
    queued = null
    // 弱网下刚看到车就点击时，下一段可能还没缓冲。让环拍继续，能切镜时再停。
    // 换画幅和换昼夜需要对齐时间，所以仍然定格在原帧。
    const outgoing = visible
    if (outgoing && !same && atRest(outgoing.dataset.shot) && video.readyState < 3) {
      video.oncanplay = () => {
        outgoing.pause()
        video.oncanplay = null
      }
    } else outgoing?.pause()
    state.shot = shot
    state.covered = false
    if (shot === 'launch') video.ontimeupdate = () => { state.covered = video.currentTime > 6.36 }
    if (same) {
      const matchTime = visible.currentTime
      video.onloadedmetadata = () => { video.currentTime = Math.min(matchTime, video.duration - 0.04) }
      video.onseeked = () => {
        if (state.paused && active === video && video !== visible && !signal.aborted) show()
      }
    } else if (!visible) {
      video.poster = path('poster') + '.webp'
    }
    stage.prepend(video)
    const cut = performance.now()
    video.onerror = () => { if (video === active) leave(false) }
    video.onwaiting = () => {
      if (video !== active || stopped()) return
      buffer(true)
      // 两段待机和音轨的循环长度不同，视频回到首帧时不用重新启动声音。
      if (visible === video && !atRest(shot)) quiet()
    }
    function show() {
      const last = visible
      visible = video
      // 昼夜切换沿用当前机位，轻轻叠化。运镜本身的切点则要干脆。
      if (same && !reduce.matches) {
        const fade = last.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' })
        fade.onfinish = () => release(last)
      } else release(last)
      if (next[shot]) {
        // 先保证当前镜头有缓冲，再安排下一段。限速时避免视频和音轨同时抢带宽。
        const prepareNext = () => {
          if (video !== active || stopped()) return
          const ranges = video.buffered
          const short = shot === 'ignition'
          if (video.currentTime < (short ? 1.9 : 1.25) &&
              (!ranges.length || ranges.end(0) < (short ? video.duration - .1 : 1.6))) return
          video.onprogress = video.ontimeupdate = null
          queued = prepare(next[shot])
          if (shot === 'idle' && !state.muted) sound.preloadLaunch()
        }
        video.onprogress = video.ontimeupdate = prepareNext
        prepareNext()
      }
    }
    video.onplaying = () => {
      if (video !== active) return
      if (stopped()) return pause()
      buffer(false)
      const firstFrame = video !== visible
      if (firstFrame) show()
      // 正常播放时点火已在 AudioContext 里紧接着排好了怠速。
      const seamless = oldShot === 'ignition' && shot === 'idle' && sound.idleScheduled && performance.now() - cut < 100
      if (needsAudio || (firstFrame && !seamless && !(same && atRest(shot)))) sync()
    }
    video.onended = () => {
      if (video !== active || signal.aborted) return
      if (shot === 'launch') leave(true)
      else if (shot === 'ignition') cue('idle')
    }
    if (compact && !visible && shot === 'orbit' && document.fonts?.status === 'loading') {
      buffer(true)
      document.fonts.ready.then(() => { if (video === active) play() })
    } else play()
  }

  function prime() {
    if (!stopped() && !state.muted && state.shot === 'orbit') sound.unlock('ignition')
  }

  function advance() {
    if (signal.aborted) return
    if (state.paused) return togglePause()
    if (!atRest(state.shot)) return
    if (!state.muted) sound.unlock(next[state.shot])
    cue(next[state.shot])
  }

  function togglePause() {
    state.paused = !state.paused
    if (state.paused) pause()
    else {
      if (!state.muted) sound.unlock(state.shot)
      play()
    }
  }

  function toggleSound() {
    state.muted = !state.muted
    if (state.muted) quiet()
    else {
      sound.unlock(state.shot)
      sync()
    }
  }

  function toggleSun() {
    if (!atRest(state.shot)) return
    state.sun = state.sun === 'day' ? 'night' : 'day'
    cue(state.shot)
  }

  function visibility() {
    hidden = document.hidden
    if (hidden) pause()
    else play()
  }

  function reframe() {
    // 同一次转屏可能越过两处分界。只替换画幅确实发生变化的镜头。
    if (!active.src.endsWith(path(state.shot) + '.mp4')) return cue(state.shot)
    if (queued && !queued.src.endsWith(path(queued.dataset.shot) + '.mp4')) {
      const shot = queued.dataset.shot
      release(queued)
      queued = prepare(shot)
    }
  }

  function stop() {
    events.abort()
    pause()
  }

  function dispose() {
    stop()
    sound.dispose()
    release(queued)
    for (const video of [...stage.children]) release(video)
  }

  document.addEventListener('visibilitychange', visibility, { signal })
  wideOrbit.addEventListener('change', reframe, { signal })
  wide.addEventListener('change', reframe, { signal })
  reduce.addEventListener('change', (e) => { if (e.matches) leave(false) }, { signal })
  window.addEventListener('hashchange', () => { if (location.hash) leave(false) }, { signal })
  cue('orbit')
  return { prime, advance, togglePause, toggleSound, toggleSun, stop, dispose }
}
