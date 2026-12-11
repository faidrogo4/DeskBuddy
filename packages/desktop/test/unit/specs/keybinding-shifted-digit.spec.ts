import { describe, it, expect } from 'vitest'
import {
  shiftedDigitAcceleratorFromInput,
  shiftedDigitKeyFromAccelerator,
  shiftedDigitKeyFromInput
} from 'common/keybinding'

const input = (code: string, mods: Partial<Record<'ctrl' | 'meta' | 'alt' | 'shift', boolean>>) => ({
  code,
  ctrl: false,
  meta: false,
  alt: false,
  shift: false,
  ...mods
})

describe('shiftedDigitKeyFromAccelerator', () => {
  it('normalises modifier spelling and order', () => {
    expect(shiftedDigitKeyFromAccelerator('Ctrl+Shift+0')).toBe('ctrl+shift+0')
    expect(shiftedDigitKeyFromAccelerator('Shift+Control+0')).toBe('ctrl+shift+0')
    expect(shiftedDigitKeyFromAccelerator('Alt+Shift+Ctrl+3')).toBe('ctrl+alt+shift+3')
  })

  it('returns null for anything but modifier+Shift+digit', () => {
    expect(shiftedDigitKeyFromAccelerator('Ctrl+0')).toBeNull()
    expect(shiftedDigitKeyFromAccelerator('Alt+1')).toBeNull()
    expect(shiftedDigitKeyFromAccelerator('Shift+1')).toBeNull()
    expect(shiftedDigitKeyFromAccelerator('Ctrl+Shift+A')).toBeNull()
    expect(shiftedDigitKeyFromAccelerator('Ctrl+Shift+F1')).toBeNull()
    expect(shiftedDigitKeyFromAccelerator('Ctrl+Shift+Num1')).toBeNull()
    expect(shiftedDigitKeyFromAccelerator('')).toBeNull()
  })
})

describe('shiftedDigitKeyFromInput', () => {
  it('agrees with the accelerator key for the physical digit row', () => {
    expect(shiftedDigitKeyFromInput(input('Digit0', { ctrl: true, shift: true }))).toBe(
      shiftedDigitKeyFromAccelerator('Ctrl+Shift+0')
    )
    expect(shiftedDigitKeyFromInput(input('Digit7', { ctrl: true, alt: true, shift: true }))).toBe(
      shiftedDigitKeyFromAccelerator('Ctrl+Alt+Shift+7')
    )
  })

  it('ignores non-digit codes, missing Shift and plain Shift', () => {
    expect(shiftedDigitKeyFromInput(input('Numpad0', { ctrl: true, shift: true }))).toBeNull()
    expect(shiftedDigitKeyFromInput(input('Digit0', { ctrl: true }))).toBeNull()
    expect(shiftedDigitKeyFromInput(input('Digit0', { shift: true }))).toBeNull()
  })
})

describe('shiftedDigitAcceleratorFromInput', () => {
  it('records what was pressed rather than the shifted symbol', () => {
    expect(shiftedDigitAcceleratorFromInput(input('Digit1', { ctrl: true, shift: true }))).toBe(
      'Ctrl+Shift+1'
    )
    expect(
      shiftedDigitAcceleratorFromInput(input('Digit0', { ctrl: true, alt: true, shift: true }))
    ).toBe('Ctrl+Alt+Shift+0')
  })

  it('returns null so other keystrokes use the library recorder', () => {
    expect(shiftedDigitAcceleratorFromInput(input('KeyA', { ctrl: true, shift: true }))).toBeNull()
    expect(shiftedDigitAcceleratorFromInput(input('Digit1', { alt: true }))).toBeNull()
    expect(shiftedDigitAcceleratorFromInput(input('Digit1', { shift: true }))).toBeNull()
  })
})
