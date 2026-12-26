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
  let ctx, master, revision = 0

  function unlock() {
    if (abort.signal.aborted || !window.AudioContext) return
    try {
      if (!ctx) {
        ctx = new AudioContext()
        master = ctx.createGain()
        master.gain.value = 0.74
        master.connect(ctx.destination)
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
    } catch { /* 无音频设备时照常放映 */ }
  }

  function load(name) {
    if (!clips.has(name)) {
      const clip = fetch(tracks[name], { signal: abort.signal })
        .then((r) => r.ok ? r.arrayBuffer() : null)
        .then((bytes) => bytes && ctx.decodeAudioData(bytes))
        .catch(() => null)
      clips.set(name, clip)
    }
    return clips.get(name)
  }

  function stop(fade = 0.065) {
    revision++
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
      const [start, loop] = await Promise.all([load('ignition'), load('idle')])
      if (id !== revision) return
      const now = ctx.currentTime, elapsed = seconds()
      const remaining = (start?.duration ?? 2.6) - elapsed
      play(start, false, now, elapsed)
      // 两段音轨已在同一采样点切开，按解码长度调度，避免计时器延迟造成断音。
      play(loop, true, now + Math.max(0, remaining), Math.max(0, -remaining))
      load('launch')
      return
    }
    const clip = await load(shot)
    if (id === revision) play(clip, shot === 'idle', ctx.currentTime, seconds(), 0.025)
  }

  function dispose() {
    abort.abort()
    stop(0)
    clips.clear()
    ctx?.close().catch(() => {})
  }

  return { unlock, sync, stop, dispose }
}
