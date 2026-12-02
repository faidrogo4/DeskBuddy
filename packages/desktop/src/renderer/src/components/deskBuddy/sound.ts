import type { SoundKind } from './brain'

// Chiptune-ish voice for the buddy, synthesized on the fly so no audio files
// ship with the app. Every sound answers something the user just did; the
// buddy never makes noise on its own.

const VOLUME = 0.07

let context: AudioContext | null = null

const audio = (): AudioContext | null => {
  if (typeof AudioContext === 'undefined') return null
  if (!context) context = new AudioContext()
  if (context.state === 'suspended') context.resume().catch(() => {})
  return context
}

interface Tone {
  /** Seconds after the sound starts. */
  at: number
  duration: number
  /** Hz at the start and end of the tone. */
  from: number
  to: number
  type?: OscillatorType
  gain?: number
  /** Tremolo rate in Hz, for a purr. */
  wobble?: number
}

const play = (tones: Tone[]): void => {
  const ctx = audio()
  if (!ctx) return
  const start = ctx.currentTime + 0.01
  for (const tone of tones) {
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    osc.type = tone.type ?? 'triangle'
    const t0 = start + tone.at
    const t1 = t0 + tone.duration
    osc.frequency.setValueAtTime(tone.from, t0)
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, tone.to), t1)
    const peak = VOLUME * (tone.gain ?? 1)
    amp.gain.setValueAtTime(0.0001, t0)
    amp.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.015, tone.duration / 3))
    amp.gain.exponentialRampToValueAtTime(0.0001, t1)
    osc.connect(amp)
    if (tone.wobble) {
      const lfo = ctx.createOscillator()
      const depth = ctx.createGain()
      lfo.frequency.value = tone.wobble
      depth.gain.value = peak * 0.8
      lfo.connect(depth).connect(amp.gain)
      lfo.start(t0)
      lfo.stop(t1)
    }
    amp.connect(ctx.destination)
    osc.start(t0)
    osc.stop(t1 + 0.02)
  }
}

/** Short syllables like "he-he-he", each a little lower than the last. */
const chirps = (count: number, pitch: number, spacing: number, length: number): Tone[] =>
  Array.from({ length: count }, (_, i) => ({
    at: i * spacing,
    duration: length,
    from: pitch * (1 - i * 0.05) * 1.15,
    to: pitch * (1 - i * 0.05),
    type: 'square' as const,
    gain: 0.6
  }))

const SOUNDS: Record<SoundKind, () => Tone[]> = {
  boop: () => [{ at: 0, duration: 0.09, from: 520, to: 820, type: 'sine', gain: 1.2 }],
  pop: () => [{ at: 0, duration: 0.06, from: 300, to: 900, type: 'sine' }],
  giggle: () => chirps(3, 880 + Math.random() * 120, 0.085, 0.055),
  laugh: () => chirps(5, 1000 + Math.random() * 150, 0.07, 0.05),
  purr: () => [{ at: 0, duration: 0.5, from: 95, to: 80, type: 'triangle', gain: 1.4, wobble: 22 }],
  whee: () => [{ at: 0, duration: 0.38, from: 420, to: 1300, type: 'sine', gain: 1.1 }],
  bonk: () => [{ at: 0, duration: 0.12, from: 200, to: 80, type: 'square', gain: 0.7 }],
  yawn: () => [
    { at: 0, duration: 0.3, from: 380, to: 520, type: 'sine' },
    { at: 0.3, duration: 0.45, from: 520, to: 260, type: 'sine' }
  ],
  huff: () => [{ at: 0, duration: 0.14, from: 240, to: 160, type: 'sawtooth', gain: 0.5 }]
}

export const playSound = (kind: SoundKind): void => {
  try {
    play(SOUNDS[kind]())
  } catch (err) {
    console.warn('Desk buddy sound failed:', err)
  }
}
