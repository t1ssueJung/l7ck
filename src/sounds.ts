import type { Method } from './App'
import { TEAM_READY_MS, TEAM_STEP_MS } from './timing'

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

function clack(ctx: AudioContext, start: number, pitch = 650, volume = .028) {
  note(ctx, pitch, start, .055, volume, 'triangle')
  rustle(ctx, start, .04, volume * .6)
}

export function playStartSound(method: Method, count = 1) {
  const ctx = context()
  if (!ctx) return
  const at = ctx.currentTime + .02
  if (method === 'ticket') {
    for (let i = 0; i < 9; i++) rustle(ctx, at + .12 + i * .15, .095, .024)
    rustle(ctx, at + 1.42, .24, .055)
    clack(ctx, at + 1.67, 720, .025)
  } else if (method === 'ladder') {
    for (let i = 0; i < 10; i++) clack(ctx, at + .17 + i * .2, 670 - i * 19, .022)
    clack(ctx, at + 2.28, 850, .04)
  } else if (method === 'slot') {
    clack(ctx, at, 310, .045)
    for (let i = 0; i < 13; i++) clack(ctx, at + .14 + i * .12, 580 + (i % 3) * 65, .023)
    clack(ctx, at + 1.69, 890, .05)
  } else if (method === 'garapon') {
    for (let i = 0; i < 13; i++) clack(ctx, at + .08 + i * .11, 470 + (i % 4) * 80, .028)
    clack(ctx, at + 1.63, 730, .05)
  } else if (method === 'running') {
    [660, 660, 990].forEach((frequency, i) => note(ctx, frequency, at + i * .35, i === 2 ? .3 : .12, .055, 'sine'))
    for (let i = 0; i < 14; i++) clack(ctx, at + 1.12 + i * .19, 280 + (i % 2) * 65, .018)
  } else if (method === 'teams') {
    clack(ctx, at, 440, .03)
    for (let i = 0; i < count; i++) clack(ctx, at + TEAM_READY_MS / 1000 + i * TEAM_STEP_MS / 1000 + .14, 380 + (i % 3) * 90, .027)
  } else if (method === 'gacha2d') {
    clack(ctx, at, 320, .04)
    for (let i = 0; i < 11; i++) clack(ctx, at + .18 + i * .12, 520 + (i % 4) * 75, .025)
    clack(ctx, at + 1.64, 780, .05)
  } else {
    for (let i = 0; i < 12; i++) clack(ctx, at + .1 + i * .12, 510 + (i % 4) * 90, .027)
    clack(ctx, at + 1.64, 820, .05)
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
  if (method === 'ticket') for (let i = 0; i < 7; i++) rustle(ctx, at + i * .16, .12, .028)
  else for (let i = 0; i < 5; i++) clack(ctx, at + i * .12, 520 + (i % 3) * 90, .027)
}
