const isOsx = process.platform === 'darwin'

const _normalizeAccelerator = (accelerator: string): string => {
  return accelerator
    .toLowerCase()
    .replace('commandorcontrol', isOsx ? 'cmd' : 'ctrl')
    .replace('cmdorctrl', isOsx ? 'cmd' : 'ctrl')
    .replace('control', 'ctrl')
    .replace('meta', 'cmd') // meta := cmd (macOS only) or super
    .replace('command', 'cmd')
    .replace('option', 'alt')
}

export const isEqualAccelerator = (a: string, b: string): boolean => {
  a = _normalizeAccelerator(a)
  b = _normalizeAccelerator(b)
  const i1 = a.indexOf('+')
  const i2 = b.indexOf('+')
  if (i1 === -1 && i2 === -1) {
    return a === b
  } else if (i1 === -1 || i2 === -1) {
    return false
  }

  const partsA = a.split('+')
  const partsB = b.split('+')
  if (partsA.length !== partsB.length) {
    return false
  }

  const intersection = new Set([...partsA, ...partsB])
  return intersection.size === partsB.length
}

// Shift+digit shortcuts can't be matched on the produced character: Shift+1 is
// `!` on US layouts, `+` on Swiss, `&` on French AZERTY (unshifted there), so the
// shortcut library never sees a digit. These helpers key such shortcuts on the
// physical digit-row key (`event.code` = `Digit0`…`Digit9`) instead.

interface ModifierState {
  ctrl: boolean
  meta: boolean
  alt: boolean
  shift: boolean
}

// Plain Shift+digit types a character, so it is never treated as a shortcut here.
const hasCommandModifier = (mods: ModifierState): boolean => mods.ctrl || mods.meta || mods.alt

const canonicalDigitKey = (mods: ModifierState, digit: string): string => {
  const parts: string[] = []
  if (mods.ctrl) parts.push('ctrl')
  if (mods.meta) parts.push('meta')
  if (mods.alt) parts.push('alt')
  parts.push('shift', digit)
  return parts.join('+')
}

/**
 * Returns a layout-independent lookup key (e.g. `ctrl+shift+0`) when the
 * accelerator is Ctrl/Alt/Meta + Shift + a top-row digit, otherwise `null`.
 */
export const shiftedDigitKeyFromAccelerator = (accelerator: string): string | null => {
  const parts = accelerator.split('+').map((part) => part.trim().toLowerCase())
  const digit = parts.pop()
  if (!digit || !/^[0-9]$/.test(digit) || !parts.includes('shift')) {
    return null
  }
  const mods: ModifierState = { ctrl: false, meta: false, alt: false, shift: true }
  for (const part of parts) {
    switch (part) {
      case 'shift':
        break
      case 'ctrl':
      case 'control':
        mods.ctrl = true
        break
      case 'cmdorctrl':
      case 'commandorcontrol':
        if (isOsx) mods.meta = true
        else mods.ctrl = true
        break
      case 'cmd':
      case 'command':
      case 'meta':
      case 'super':
        mods.meta = true
        break
      case 'alt':
      case 'option':
      case 'altgr':
        mods.alt = true
        break
      default:
        return null
    }
  }
  return hasCommandModifier(mods) ? canonicalDigitKey(mods, digit) : null
}

/** Fields shared by Electron's `Input` and a DOM `KeyboardEvent`, normalised. */
export interface PhysicalKeyInput {
  code: string
  ctrl: boolean
  meta: boolean
  alt: boolean
  shift: boolean
}

const digitFromCode = (code: string): string | null => {
  const match = /^Digit([0-9])$/.exec(code)
  return match ? match[1] : null
}

/** The lookup key for a keystroke, matching {@link shiftedDigitKeyFromAccelerator}. */
export const shiftedDigitKeyFromInput = (input: PhysicalKeyInput): string | null => {
  const digit = digitFromCode(input.code)
  if (!digit || !input.shift || !hasCommandModifier(input)) {
    return null
  }
  return canonicalDigitKey(input, digit)
}

/**
 * The Electron accelerator for a Shift+digit keystroke as the user physically
 * pressed it (`Ctrl+Shift+1`, not `Ctrl+!`), or `null` for any other keystroke.
 */
export const shiftedDigitAcceleratorFromInput = (input: PhysicalKeyInput): string | null => {
  const digit = digitFromCode(input.code)
  if (!digit || !input.shift || !hasCommandModifier(input)) {
    return null
  }
  const parts: string[] = []
  if (input.ctrl) parts.push('Ctrl')
  if (input.meta) parts.push(isOsx ? 'Command' : 'Super')
  if (input.alt) parts.push('Alt')
  parts.push('Shift', digit)
  return parts.join('+')
}
