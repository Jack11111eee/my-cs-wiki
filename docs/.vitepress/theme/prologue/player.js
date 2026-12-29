import { createSound } from './sound.js'

const next = { approach: 'ignition', scenic: 'ignition', ignition: 'idle', idle: 'launch' }
const cameras = ['main', 'side', 'rear']
const cameraLoops = 4
const looping = (shot) => shot === 'scenic' || shot === 'idle'
export const atRest = (shot) => shot === 'approach' || looping(shot)

// 根据横屏和手机上实测的画面平均亮度匹配曝光。按 cameras 排列，避免切镜时读回视频像素。
const levels = {
  scenic: { day: [[120, 144, 108], [105, 143, 105]], night: [[45, 46, 40], [31, 54, 32]] },
  idle: { day: [[118, 120, 102], [106, 134, 97]], night: [[54, 55, 37], [44, 54, 28]] }
}

function changeCamera(last, video, timing) {
  const { shot, sun, camera } = video.dataset
  const portrait = video.clientHeight > video.clientWidth * 1.25
  const row = levels[shot][sun][portrait ? 1 : 0]
  const a = row[cameras.indexOf(last.dataset.camera)], b = row[cameras.indexOf(camera)]
  const gain = Math.max(.76, Math.min(a, b) / Math.max(a, b))
  const normal = { filter: 'brightness(1)' }, dim = { filter: `brightness(${gain})` }
  // 只调较亮的一镜。任意时刻只看见一辆车，切镜时没有重影或黑帧。
  if (a > b) return last.animate([normal, dim], timing)
  last.hidden = true
  return video.animate([dim, normal], timing)
}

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

// 同一机位的两套片源逐帧对应。原片一直播放，新片在下面先定位到即将到达的帧，
// 再等原片追上。两片都按原速走，避免在 WebKit 上调速导致画面跳到关键帧。
function blendDaylight(from, to, state, finish) {
  let frame, timer, last, started, duration, drift
  // 循环片只有首帧是关键帧。越靠后，解码需要的提前量越大。
  let mix = 0, lead = from.loop ? Math.max(.24, .1 + from.currentTime * .08) : .24
  const forward = () => state.sun === to.dataset.sun

  function position() {
    to.pause()
    started = drift = null
    const time = from.currentTime
    const remaining = from.duration - time
    // 临近片尾直接预备下一圈，省去从头解码整段。
    const ahead = from.loop && remaining < 1.15 ? Math.max(lead, remaining) : lead
    const seek = state.paused ? time : time + ahead
    to.currentTime = from.loop ? seek % to.duration : Math.min(seek, to.duration - .001)
  }

  function aligned(now) {
    if (to.readyState < 2 || to.seeking || from.seeking) return false
    let gap = from.currentTime - to.currentTime
    if (from.loop) gap -= Math.round(gap / from.duration) * from.duration
    if (state.paused) return Math.abs(gap) < .02
    if (started == null) {
      // 给解码器约半帧的启动余量。
      if (gap < -.023 || from.paused) return false
      started = now
      to.play().catch(error => {
        if (error.name !== 'AbortError') finish(false)
      })
      return false
    }
    if (to.paused || to.readyState < 3 || now - started < 75) return false
    if (Math.abs(gap) <= (mix ? .055 : .025)) return true
    // 网络或解码较慢时，按本次迟到量一次性留够提前量。只重定还没露面的候选。
    if (!mix && now - started > 120) {
      lead = Math.min(2, lead + Math.abs(gap) + .14)
      position()
    }
    return false
  }

  function fadeTime() {
    if (state.paused || from.dataset.shot !== 'approach') return 1600
    // 渐变要么在硬切前结束，要么等两边都切完再开始。片头即将结束则让山口镜头接手。
    const cut = [9, 12, 15, 20].find(t => t > Math.min(from.currentTime, to.currentTime))
    const left = cut - Math.max(from.currentTime, to.currentTime)
    return left >= .95 ? Math.min(1600, (left - .065) * 1000) : 0
  }

  function tick(now) {
    const step = last == null ? 0 : Math.min(50, now - last)
    last = now
    if (!forward() && !mix) return finish(false)
    if (aligned(now)) {
      if (!duration) duration = fadeTime()
      if (duration) {
        mix += (forward() ? 1 : -1) * step / duration
        if (mix >= 1 || mix <= 0 && !forward()) return finish(forward())
        if (mix > .4 || !forward()) state.twilight = ''
      }
      drift = null
    } else if (mix && !state.paused) {
      // 后台恢复或新片中途失速时，先淡回仍在播放的原片，再在下层重新对帧。
      drift ??= now
      if (now - drift > 100) {
        mix = Math.max(0, mix - step / 360)
        if (!mix) {
          duration = null
          position()
        }
      }
    }
    from.style.opacity = mix ? 1 - mix * mix * (3 - 2 * mix) : ''
    frame = requestAnimationFrame(tick)
  }

  function clear() {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
  }

  function run() {
    clear()
    last = started = drift = null
    timer = setTimeout(() => finish(false), 12000)
    if (state.paused && to.readyState) position()
    frame = requestAnimationFrame(tick)
  }

  to.onloadedmetadata = position
  return {
    to, run,
    suspend() { clear(); to.pause() },
    dispose() { clear(); to.onloadedmetadata = null; from.style.opacity = '' },
    fail() { finish(false) }
  }
}

// active 是选中的片源，visible 是最后开播或暂停对齐的画面。
// queued 专供点火、怠速和出发。standby 只管自动转入风景和待机换机位。
export function createPlayer(stage, base, state, leave) {
  const smallPoster = document.documentElement.hasAttribute('data-compact-intro')
  const compact = preferCompact(smallPoster)
  const sound = createSound(compact)
  const events = new AbortController()
  const { signal } = events
  // 远景和熄灯机位留有足够的横向空间，横放的平板可直接用宽幅。首帧见 config.mts。
  const wideLandscape = matchMedia('(min-aspect-ratio: 5/4)')
  const wide = matchMedia('(min-aspect-ratio: 3/2)')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const unavailable = new Set()
  let active, visible, queued, standby, fade, daylight, timer, standbyTimer
  let elapsed = 0, previousTime = 0
  let hidden = document.hidden, needsAudio = true
  const stopped = () => hidden || state.paused || signal.aborted

  function path(shot, camera = 'main', sun = state.sun) {
    // 海报始终复用首屏请求，实际视频按测得的速度选一套。
    const small = shot === 'poster' ? smallPoster : compact
    const framing = shot === 'approach' || shot === 'scenic' || shot === 'poster' ? wideLandscape : wide
    const name = shot + (camera === 'main' ? '' : '-' + camera)
    return base + (small ? 'compact/' : '') + (framing.matches ? 'wide/' : 'tall/') + sun + '/' + name
  }

  function matches(video, sun = state.sun) {
    return video.src.endsWith(path(video.dataset.shot, video.dataset.camera, sun) + '.mp4')
  }

  function prepare(shot, camera = 'main', sun = state.sun) {
    const video = document.createElement('video')
    video.muted = video.defaultMuted = video.playsInline = true
    video.disablePictureInPicture = video.disableRemotePlayback = true
    video.dataset.shot = shot
    video.dataset.camera = camera
    video.dataset.sun = sun
    video.loop = looping(shot)
    video.preload = 'auto'
    video.onerror = () => failed(video)
    video.onplaying = () => playing(video)
    video.onended = () => ended(video)
    video.onwaiting = () => {
      if (video !== active || stopped()) return
      buffer(true)
      // 待机音轨自成循环，视频回到首帧时不重启声音。
      if (visible === video && !atRest(shot)) quiet()
    }
    video.onprogress = video.ontimeupdate = () => {
      if (video === active && video === visible && !stopped()) update()
    }
    if (!compact && (shot === 'ignition' || shot === 'launch')) {
      // 蜂窝网络下有些浏览器只预载约 0.3 秒。缓存不足以跨过第一处剪辑时，
      // 让解码器先定位到首帧。只做一次，且不对已经上屏的影片操作。
      video.onsuspend = () => {
        video.onsuspend = null
        if (video !== queued || stopped() || video.error || video.seeking) return
        const { buffered } = video
        if (buffered.length && buffered.end(0) < .76) video.currentTime = 0
      }
    }
    video.src = path(shot, camera, sun) + '.mp4'
    return video
  }

  function release(video) {
    if (!video) return
    video.oncanplay = video.onplaying = video.onended = video.onerror = video.onwaiting = null
    video.onloadedmetadata = video.onseeked = video.ontimeupdate = video.onprogress = video.onsuspend = null
    video.pause()
    video.removeAttribute('src')
    video.load()
    video.remove()
  }

  function buffer(loading) {
    clearTimeout(timer)
    state.loading = loading
    if (loading && !stopped()) timer = setTimeout(() => failed(active), 12000)
  }

  function dropStandby() {
    clearTimeout(standbyTimer)
    release(standby)
    standby = null
  }

  // 切换光线不抢走主播放器。即使另一套素材在下载，原片仍能结束、换机位或响应点火。
  function cancelDaylight() {
    if (!daylight) return
    const { to, dispose } = daylight
    daylight = null
    dispose()
    release(to)
  }

  function adjustDaylight() {
    if (daylight || !visible || visible !== active || !atRest(state.shot) ||
        visible.dataset.sun === state.sun || signal.aborted || hidden) return
    // 暂停期间曝光动画也停着，不能等它的结束事件再换光。
    if (fade && !state.paused) return
    if (fade) finishFade()
    if (!state.paused && state.shot === 'approach' && visible.duration - visible.currentTime < 1.3) {
      // 通常由下一镜接手。若风景片缺失，仍可在已经停下的末帧换光。
      if (visible.ended && !standby) cue(state.shot)
      return
    }
    const from = visible, to = prepare(state.shot, from.dataset.camera)
    stage.prepend(to)
    const finish = (useTarget) => {
      if (daylight?.to !== to) return
      state.twilight = ''
      daylight.dispose()
      daylight = null
      if (useTarget) {
        release(from)
        visible = to
        if (active === from) active = to
        previousTime = to.currentTime
      } else {
        release(to)
        if (active === from) state.sun = from.dataset.sun
      }
      if (active !== visible) return
      if (queued && !matches(queued)) {
        release(queued)
        queued = null
      }
      if (standby && !matches(standby)) dropStandby()
      if (!stopped()) update()
    }
    daylight = blendDaylight(from, to, state, finish)
    daylight.run()
  }

  function failed(video) {
    if (signal.aborted) return
    if (video === daylight?.to) return daylight.fail()
    if (video === standby) {
      // 候选机位不可用时继续播放旧片，避免每个 timeupdate 都重发同一请求。
      unavailable.add(path(video.dataset.shot, video.dataset.camera, video.dataset.sun))
      dropStandby()
      elapsed = 0
      if (active.ended) adjustDaylight()
      return
    }
    if (video !== active) return
    if (visible?.dataset.shot === state.shot) {
      // 转场期间解码失败，撤回到尚未释放的机位或画幅。
      if (video === visible && fade && !fade.last.error) {
        if (fade.last.dataset.camera !== video.dataset.camera) {
          unavailable.add(path(state.shot, video.dataset.camera))
          elapsed = 0
        }
        visible = fade.last
        finishFade(true)
        previousTime = visible.currentTime
      }
      if (video !== visible) {
        // 新画面可能已开始预载另一套昼夜素材。
        dropStandby()
        release(video)
        active = visible
        state.sun = visible.dataset.sun
        state.twilight = ''
        if (queued && !matches(queued)) {
          release(queued)
          queued = null
        }
        if (visible.error) return leave(false)
        if (!atRest(state.shot)) quiet()
        buffer(false)
        play()
        return
      }
      if (video.dataset.camera !== 'main') {
        unavailable.add(path(state.shot, video.dataset.camera))
        cue(state.shot)
        return
      }
    }
    leave(false)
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

  // 点火特写共 19 帧，按画面时间亮灯，预载和等待解码不计时。
  let cancelLamps
  function followLamps(video) {
    cancelLamps?.()
    if (state.lampFrame >= 19) return
    if (reduce.matches) {
      state.lampFrame = 19
      return
    }
    const presented = !!video.requestVideoFrameCallback && !!video.cancelVideoFrameCallback
    let id
    function sample(_, frame) {
      if (stopped() || active !== video || visible !== video) return
      const time = frame?.mediaTime ?? video.currentTime
      state.lampFrame = Math.min(19, Math.floor(time * 25 + .001))
      if (state.lampFrame === 19) {
        cancelLamps = null
        return
      }
      id = presented ? video.requestVideoFrameCallback(sample) : requestAnimationFrame(sample)
    }
    cancelLamps = () => {
      if (presented) video.cancelVideoFrameCallback(id)
      else cancelAnimationFrame(id)
      cancelLamps = null
    }
    sample()
  }

  function pause() {
    cancelLamps?.()
    active?.pause()
    if (visible !== active) visible?.pause()
    if (daylight) {
      if (hidden || signal.aborted) daylight.suspend()
      else daylight.run()
    }
    standby?.pause()
    fade?.last.pause()
    fade?.animation.pause()
    quiet()
    clearTimeout(timer)
    clearTimeout(standbyTimer)
    // 预载好的下一段可能不会再触发 canplay。
    if (state.paused && active) {
      ready(active)
      adjustDaylight()
    }
  }

  function play() {
    if (stopped()) return
    if (daylight) daylight.run()
    else adjustDaylight()
    const video = active
    if (video.error) return failed(video)
    if (fade?.animation.playState === 'paused') fade.animation.play()
    if (video.ended) {
      if (needsAudio && state.shot === 'approach') sync()
      return ended(video)
    }
    if (!video.paused && video.readyState >= 3) return
    buffer(true)
    video.play().catch((error) => {
      if (video !== active || stopped()) return
      if (error.name === 'AbortError' && !video.paused) return
      if (error.name !== 'NotAllowedError') return failed(video)
      // 低电量模式等环境可能拦下自动播放，此时保留海报，等一次手势。
      state.paused = true
      pause()
      buffer(false)
    })
  }

  function cue(shot, camera = 'main') {
    const same = visible?.dataset.shot === shot
    const url = path(shot, camera) + '.mp4'
    dropStandby()
    if (active && active !== visible) release(active)
    // 连续切换又回到原片时，复用仍在屏幕上的视频。
    if (same && !visible.error && visible.src.endsWith(url)) {
      active = visible
      buffer(false)
      return play()
    }
    // 转屏时让点火和加速的声音跟着画面停下，等新机位就绪再从原处接上。
    if (same && !atRest(shot)) quiet()
    cancelLamps?.()
    if (shot === 'ignition' && !same) state.lampFrame = 0
    if (queued && (queued.error || !matches(queued))) {
      release(queued)
      queued = null
    }
    const video = active = queued?.src.endsWith(url) ? queued : prepare(shot, camera)
    if (video === queued) queued = null
    // 弱网下提前点火或出发，等下一段能播再停。只有转屏重构时需要定格对齐。
    if (same) cancelDaylight()
    if (same || !atRest(visible?.dataset.shot)) visible?.pause()
    state.shot = shot
    if (!same) state.covered = false
    if (same) {
      const matchTime = visible.currentTime
      video.onloadedmetadata = () => { video.currentTime = Math.min(matchTime, video.duration - 0.04) }
    } else if (!visible) {
      video.poster = path('poster') + '.webp'
    }
    video.oncanplay = video.onseeked = () => ready(video)
    stage.prepend(video)
    if (compact && !visible && shot === 'approach' && document.fonts?.status === 'loading') {
      buffer(true)
      document.fonts.ready.then(() => { if (video === active) play() })
    } else play()
  }

  function ready(video) {
    if (video !== active || video === visible || video.seeking || signal.aborted || video.readyState < 2) return
    const same = visible?.dataset.shot === state.shot
    // 跨镜头等首帧时也能暂停、切昼夜。不要让上一段的末帧挡住已就绪的画面。
    if (state.paused) {
      buffer(false)
      show(video, same ? 240 : 0)
    } else if (same && !stopped() && !video.paused && video.readyState >= 3) playing(video)
  }

  function finishFade(keepLast = false) {
    if (!fade) return
    fade.animation.onfinish = null
    fade.animation.cancel()
    if (keepLast) fade.last.hidden = false
    else release(fade.last)
    fade = null
  }

  function show(video, duration) {
    cancelDaylight()
    finishFade()
    const last = visible
    visible = video
    if (state.sun === video.dataset.sun) state.twilight = ''
    if (!last || last.dataset.shot !== state.shot || last.dataset.camera !== video.dataset.camera) elapsed = 0
    previousTime = video.currentTime
    if (last?.animate && duration && !reduce.matches) {
      const timing = { duration, fill: 'forwards', easing: 'ease-in-out' }
      const animation = last.dataset.camera === video.dataset.camera
        ? last.animate([{ opacity: 1 }, { opacity: 0 }], timing)
        : changeCamera(last, video, timing)
      fade = { last, animation }
      animation.onfinish = () => {
        finishFade()
        adjustDaylight()
      }
    } else release(last)
    adjustDaylight()
    if (!stopped()) update()
  }

  function playing(video) {
    if (stopped()) return video.pause()
    if (video === standby) {
      // 自动换片沿用声音和点火/出发预载，只在新片确实开播后交接。
      clearTimeout(standbyTimer)
      standby = null
      active = video
      const sameShot = state.shot === video.dataset.shot
      state.shot = video.dataset.shot
      buffer(false)
      show(video, sameShot ? 1200 : 0)
      return
    }
    if (video !== active || (video !== visible && video.seeking)) return
    buffer(false)
    const oldShot = visible?.dataset.shot
    const firstFrame = video !== visible
    const same = oldShot === state.shot
    if (firstFrame) show(video, same ? 240 : 0)
    else update()
    if (state.shot === 'ignition') followLamps(video)
    // 正常播放时点火声后已经紧接着排好了怠速。
    const seamless = oldShot === 'ignition' && state.shot === 'idle' && sound.idleScheduled
    if (needsAudio || (firstFrame && !seamless && !(same && atRest(state.shot)))) sync()
  }

  function ended(video) {
    if (video !== active || stopped()) return
    if (state.shot === 'launch') leave(true)
    else if (state.shot === 'ignition') cue('idle')
    else if (state.shot === 'approach') {
      update()
      if (!standby) adjustDaylight()
    }
  }

  function update() {
    const { shot, camera } = active.dataset
    const { currentTime, duration, buffered } = active
    if (shot === 'launch') {
      state.covered = currentTime > 6.36
      return
    }
    // 先保证当前镜头，再预备点火、怠速或出发，待机机位最后按需加载。
    if (!queued) {
      const short = shot === 'ignition'
      if (currentTime < (short ? 1.9 : 1.25) &&
          (!buffered.length || buffered.end(0) < (short ? duration - .1 : 1.6))) return
      queued = prepare(next[shot])
      if (shot === 'idle' && !state.muted) sound.preloadLaunch()
    }
    if (!atRest(shot)) return
    if (shot === 'approach') {
      if (duration - currentTime > 12 || unavailable.has(path('scenic', 'main', active.dataset.sun))) return
      if (!standby) standby = prepare('scenic', 'main', active.dataset.sun)
      if (!active.ended) return
    } else {
      // 从媒体时间累计实际播放量，原生循环时只补上跨过片尾的时间。
      const delta = currentTime - previousTime
      elapsed += delta < -duration / 2 ? duration + delta : Math.max(0, delta)
      previousTime = currentTime
      if (elapsed < (cameraLoops - 1) * duration) return
      if (!standby) {
        const index = cameras.indexOf(camera)
        for (let offset = 1; offset < cameras.length; offset++) {
          const candidate = cameras[(index + offset) % cameras.length]
          if (unavailable.has(path(shot, candidate, active.dataset.sun))) continue
          standby = prepare(shot, candidate, active.dataset.sun)
          break
        }
      }
      if (elapsed < cameraLoops * duration || !standby) return
    }
    if (daylight && looping(shot)) return
    if (!standby.paused) return
    const video = standby
    if (!video.parentNode) stage.prepend(video)
    clearTimeout(standbyTimer)
    standbyTimer = setTimeout(() => failed(video), 12000)
    video.play().catch((error) => {
      if (error.name === 'AbortError' && !video.paused) return
      if (video === standby && !stopped()) failed(video)
    })
  }

  function prime() {
    if (!stopped() && !state.muted && next[state.shot] === 'ignition') sound.unlock('ignition')
  }

  function advance() {
    if (signal.aborted) return
    if (state.paused) return togglePause()
    if (!atRest(state.shot)) return
    if (!state.muted) sound.unlock(next[state.shot])
    cue(next[state.shot])
  }

  function togglePause() {
    if (signal.aborted) return
    state.paused = !state.paused
    if (state.paused) pause()
    else {
      if (!state.muted) sound.unlock(state.shot)
      play()
    }
  }

  function toggleSound() {
    if (signal.aborted) return
    state.muted = !state.muted
    if (state.muted) quiet()
    else {
      sound.unlock(state.shot)
      sync()
    }
  }

  function toggleSun() {
    if (signal.aborted || !atRest(state.shot)) return
    state.sun = state.sun === 'day' ? 'night' : 'day'
    state.twilight = !reduce.matches && visible && visible.dataset.sun !== state.sun ? state.sun : ''
    if (reduce.matches || !visible || active !== visible) cue(state.shot, active.dataset.camera)
    else adjustDaylight()
  }

  function visibility() {
    hidden = document.hidden
    if (hidden) pause()
    else if (state.paused) {
      if (daylight) daylight.run()
      else adjustDaylight()
    } else play()
  }

  function reframe() {
    // 同一次转屏可能越过两处分界。只替换画幅确实发生变化的镜头。
    if (!matches(active, active.dataset.sun)) return cue(state.shot, active.dataset.camera)
    if (queued && !matches(queued)) {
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
    cancelDaylight()
    finishFade()
    dropStandby()
    release(queued)
    for (const video of [...stage.children]) release(video)
  }

  document.addEventListener('visibilitychange', visibility, { signal })
  wideLandscape.addEventListener('change', reframe, { signal })
  wide.addEventListener('change', reframe, { signal })
  reduce.addEventListener('change', (e) => { if (e.matches) leave(false) }, { signal })
  window.addEventListener('hashchange', () => { if (location.hash) leave(false) }, { signal })
  cue('approach')
  return { prime, advance, togglePause, toggleSound, toggleSun, stop, dispose }
}
