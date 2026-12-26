import wind from './audio/wind.mp3'
import ignition from './audio/ignition.mp3'
import idle from './audio/idle.mp3'
import launch from './audio/launch.mp3'

const tracks = { wind, ignition, idle, launch }

// 只在用户手势里唤醒音频设备。网络慢时按画面当前的时间切入，声音永远不阻塞镜头。
export function createSound() {
  const clips = new Map()
  const live = new Set()
  const abort = new AbortController()
  let ctx, master, output, revision = 0, idleScheduled = false

  function connect(context) {
    ctx = context
    master = ctx.createGain()
    master.gain.value = 0.74
    master.connect(ctx.destination)
  }

  function open() {
    // 某些浏览器首次同步打开音频设备会卡住画面。先建立静音时钟，
    // 再异步接到系统默认输出。既不枚举设备，也不请求麦克风。
    if (AudioContext.prototype.setSinkId) {
      try {
        const clock = new AudioContext({ sampleRate: 48000, sinkId: { type: 'none' } })
        connect(clock)
        if (clock.sinkId?.type === 'none') {
          output = clock.setSinkId('').catch(() => {
            clock.close().catch(() => {})
            if (!abort.signal.aborted) connect(new AudioContext())
          }).catch(() => {})
        }
        return
      } catch { /* 不支持静音时钟时直接接默认输出 */ }
    }
    connect(new AudioContext())
  }

  function unlock(cue) {
    if (abort.signal.aborted || !window.AudioContext) return
    try {
      if (!ctx) open()
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
      if (cue && cue !== 'orbit') load(cue)
    } catch { /* 无音频设备时照常放映 */ }
  }

  function load(name) {
    if (!clips.has(name)) {
      const clip = fetch(tracks[name], { signal: abort.signal })
        .then((r) => r.ok ? r.arrayBuffer() : null)
        .then((bytes) => bytes && ctx.decodeAudioData(bytes))
        .catch(() => null)
      clips.set(name, Promise.all([clip, output]).then(([decoded]) => decoded))
    }
    return clips.get(name)
  }

  function stop(fade = 0.065) {
    revision++
    idleScheduled = false
    for (const { source, gain } of live) {
      const now = ctx.currentTime
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(gain.value, now)
      gain.linearRampToValueAtTime(0, now + fade)
      source.stop(now + fade)
    }
    live.clear()
  }

  function play(buffer, loop, at, offset = 0, fade = 0) {
    if (!buffer || (!loop && offset >= buffer.duration)) return
    const source = ctx.createBufferSource(), level = ctx.createGain()
    const entry = { source, gain: level.gain }
    live.add(entry)
    source.buffer = buffer
    source.loop = loop
    source.connect(level).connect(master)
    source.onended = () => {
      source.disconnect()
      level.disconnect()
      live.delete(entry)
    }
    if (fade) {
      level.gain.setValueAtTime(0, at)
      level.gain.linearRampToValueAtTime(1, at + fade)
    }
    source.start(at, offset % buffer.duration)
  }

  async function sync(shot, seconds) {
    stop()
    if (!ctx || abort.signal.aborted) return
    const id = revision
    if (shot !== 'launch') {
      load('wind').then((clip) => {
        if (id === revision) play(clip, true, ctx.currentTime, ctx.currentTime, 0.2)
      })
    }
    if (shot === 'orbit') return
    if (shot === 'ignition') {
      // 并行下载，但不让较长的怠速音轨拖慢点火。
      const pending = load('idle')
      const start = await load('ignition')
      if (id !== revision) return
      const now = ctx.currentTime, elapsed = seconds()
      const join = now + (start?.duration ?? 2.6) - elapsed
      play(start, false, now, elapsed)
      const loop = await pending
      if (id !== revision) return
      // 两段音轨按采样点衔接。下载太迟时，下一镜会直接按播放进度接手。
      play(loop, true, Math.max(join, ctx.currentTime), Math.max(0, ctx.currentTime - join))
      idleScheduled = !!loop
      load('launch')
      return
    }
    const clip = await load(shot)
    if (id !== revision) return
    play(clip, shot === 'idle', ctx.currentTime, seconds(), 0.025)
    if (shot === 'idle') load('launch')
  }

  function dispose() {
    abort.abort()
    stop(0)
    clips.clear()
    ctx?.close().catch(() => {})
  }

  return { unlock, sync, stop, dispose, get idleScheduled() { return idleScheduled } }
}
