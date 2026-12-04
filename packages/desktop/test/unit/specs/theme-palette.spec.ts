import { describe, expect, it } from 'vitest'
import { ANIMATED_THEMES } from 'common/animatedThemes'
import { themes } from '@/prefComponents/theme/config'
import {
  getThemePreviewColors,
  getThemeSwatches,
  parseColor,
  readRootVariables
} from '@/prefComponents/theme/palette'

const HEX = /^#[0-9a-f]{6}$/

describe('theme palette', () => {
  for (const { name } of themes) {
    it(`${name} has distinct swatches that include its background and text`, () => {
      const swatches = getThemeSwatches(name)
      expect(swatches.length).toBeGreaterThanOrEqual(3)
      expect(swatches.length).toBeLessThanOrEqual(6)
      for (const swatch of swatches) expect(swatch.color).toMatch(HEX)
      const roles = swatches.map((swatch) => swatch.role)
      // An animated theme's reading surface often matches its scene's tone.
      expect(roles.some((role) => role === 'background' || role === 'scene')).toBe(true)
      expect(roles).toContain('text')
      expect(new Set(swatches.map((swatch) => swatch.color)).size).toBe(swatches.length)
    })

    it(`${name} has preview colors`, () => {
      const preview = getThemePreviewColors(name)
      expect(preview).toBeDefined()
      for (const [key, value] of Object.entries(preview ?? {})) {
        if (key !== 'surfaceAlpha') expect(value).toMatch(HEX)
      }
    })
  }

  it('reads colors from the theme sheet itself', () => {
    const colors = Object.fromEntries(getThemeSwatches('dracula').map((s) => [s.role, s.color]))
    expect(colors.background).toBe('#282a36')
    expect(colors.text).toBe('#f8f8f2')
    expect(colors.accent).toBe('#bd93f9')
  })

  it('falls back to the base sheet for the default light theme', () => {
    const preview = getThemePreviewColors('light')
    expect(preview?.background).toBe('#ffffff')
    expect(preview?.accent).toBe('#c93e28')
    expect(preview?.link).toBe('#c93e28')
  })

  it('leads animated themes with their scene color', () => {
    for (const def of ANIMATED_THEMES) {
      expect(getThemeSwatches(def.id)[0]).toEqual({
        role: 'scene',
        color: def.sky,
        fill: def.preview
      })
      expect(getThemePreviewColors(def.id)?.surfaceAlpha).toBe(def.surfaceAlpha)
    }
  })

  it('returns nothing for an unknown theme', () => {
    expect(getThemeSwatches('no-such-theme')).toEqual([])
    expect(getThemePreviewColors('no-such-theme')).toBeUndefined()
  })

  it('only reads top-level :root blocks', () => {
    const vars = readRootVariables(
      ':root { --a: #111; } body.x :root-ish { --a: #222 } .y { --b: red } :root{--c:var(--a)}'
    )
    expect(vars.get('a')).toBe('#111')
    expect(vars.has('b')).toBe(false)
    expect(vars.get('c')).toBe('var(--a)')
  })

  it('parses the color forms the themes use', () => {
    expect(parseColor('#abc')).toEqual({ r: 170, g: 187, b: 204, a: 1 })
    expect(parseColor('#28293680')?.a).toBeCloseTo(0.5, 2)
    expect(parseColor('rgba(201, 62, 40, 0.25)')).toEqual({ r: 201, g: 62, b: 40, a: 0.25 })
    expect(parseColor('rgb(1 2 3 / 50%)')).toEqual({ r: 1, g: 2, b: 3, a: 0.5 })
    expect(parseColor('transparent')?.a).toBe(0)
    expect(parseColor('linear-gradient(red, blue)')).toBeUndefined()
  })
})
