import type { Method } from './App'

let audio: AudioContext | null = null

function context() {
  try {
    if (!audio) audio = new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    return audio
  } catch { return null }
}

function note(ctx: AudioContext, frequency: number, start: number, length: number, volume = .075, shape: OscillatorType = 'sine') {
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = shape
  oscillator.frequency.setValueAtTime(frequency, start)
  gain.gain.setValueAtTime(.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + .015)
  gain.gain.exponentialRampToValueAtTime(.0001, start + length)
  oscillator.connect(gain).connect(ctx.destination)
  oscillator.start(start)
  oscillator.stop(start + length + .02)
}

function rustle(ctx: AudioContext, start: number, length: number, volume = .028) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate)
  const channel = buffer.getChannelData(0)
  for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = 900
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(.0001, start)
  gain.gain.linearRampToValueAtTime(volume, start + .02)
  gain.gain.linearRampToValueAtTime(.0001, start + length)
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start(start)
  source.stop(start + length)
}

export function playStartSound(method: Method) {
  const ctx = context()
  if (!ctx) return
  const at = ctx.currentTime + .02
  if (method === 'ticket') {
    for (let i = 0; i < 12; i++) rustle(ctx, at + i * .21, .14, .022 + i * .001)
    rustle(ctx, at + 2.72, .32, .055)
    note(ctx, 720, at + 2.83, .2, .04, 'triangle')
  } else if (method === 'ladder') {
    for (let i = 0; i < 10; i++) note(ctx, 660 - i * 28, at + i * .27, .12, .035, 'triangle')
    note(ctx, 820, at + 2.8, .24, .055, 'triangle')
  } else if (method === 'garapon') {
    for (let i = 0; i < 15; i++) note(ctx, 240 + (i % 4) * 38, at + i * .18, .09, .035, 'triangle')
    note(ctx, 520, at + 2.82, .25, .05, 'sine')
  } else if (method === 'running') {
    [660, 660, 660, 990].forEach((frequency, i) => note(ctx, frequency, at + i * .58, i === 3 ? .42 : .16, .065, 'sine'))
  } else if (method === 'teams') {
    [320, 450, 380, 560].forEach((frequency, i) => note(ctx, frequency, at + i * .19, .13, .05, 'triangle'))
  } else if (method === 'gacha2d') {
    for (let i = 0; i < 12; i++) note(ctx, 430 - (i % 4) * 45, at + i * .21, .12, .036, 'triangle')
    note(ctx, 630, at + 2.82, .2, .055, 'sine')
  } else {
    for (let i = 0; i < 12; i++) note(ctx, 370 + (i % 4) * 50, at + i * .2, .12, .035, 'triangle')
    note(ctx, 760, at + 2.82, .22, .05, 'sine')
  }
}

export function playFinishSound(method: Method, penalty = false) {
  const ctx = context()
  if (!ctx) return
  const at = ctx.currentTime + .02
  const frequencies = penalty ? [520, 440, 350] : method === 'running' ? [523, 659, 784, 1047] : [587, 740, 880, 1175]
  frequencies.forEach((frequency, i) => note(ctx, frequency, at + i * .13, i === frequencies.length - 1 ? .48 : .18, .07, 'triangle'))
}

export function playShuffleSound(method: Method) {
  const ctx = context()
  if (!ctx) return
  const at = ctx.currentTime + .02
  if (method === 'ticket') for (let i = 0; i < 6; i++) rustle(ctx, at + i * .18, .16, .026)
  else for (let i = 0; i < 4; i++) note(ctx, 380 + i * 85, at + i * .11, .1, .04, 'triangle')
}
