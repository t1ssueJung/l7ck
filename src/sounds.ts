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
    for (let i = 0; i < 7; i++) rustle(ctx, at + i * .21, .14, .024)
  } else if (method === 'ladder') {
    [740, 660, 590, 520, 470].forEach((frequency, i) => note(ctx, frequency, at + i * .28, .17, .055, 'triangle'))
  } else if (method === 'garapon') {
    for (let i = 0; i < 9; i++) note(ctx, 280 + (i % 3) * 45, at + i * .14, .1, .04, 'triangle')
  } else if (method === 'running') {
    [660, 660, 660, 990].forEach((frequency, i) => note(ctx, frequency, at + i * .58, i === 3 ? .42 : .16, .065, 'sine'))
  } else if (method === 'teams') {
    [320, 450, 380, 560].forEach((frequency, i) => note(ctx, frequency, at + i * .19, .13, .05, 'triangle'))
  } else if (method === 'gacha2d') {
    [430, 360, 290, 530].forEach((frequency, i) => note(ctx, frequency, at + i * .18, .14, .048, 'triangle'))
  } else {
    [380, 450, 540, 680].forEach((frequency, i) => note(ctx, frequency, at + i * .15, .15, .05, 'triangle'))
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
