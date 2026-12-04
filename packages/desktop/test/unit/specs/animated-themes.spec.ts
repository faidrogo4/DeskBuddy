import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'
import { ANIMATED_THEMES, getAnimatedTheme, type AnimatedThemeDef } from 'common/animatedThemes'
import { getThemeBackgroundColor, isDarkThemeId } from 'common/theme'
import { themes as prefThemes, getThemeLabelKey } from '@/prefComponents/theme/config'
import { SCENES } from '@/animatedThemes/scenes'
import { buildAnimatedThemeCss } from '@/animatedThemes/themeCss'
import { contrastRatio } from '@/util/themeCustomization'

const en = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../../static/locales/en.json'), 'utf8')
) as { menu: { theme: Record<string, string> } }

const rgb = (hex: string): number[] => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

// The reading surface is translucent, so what text actually sits on depends on
// the scene behind it. Checking against the surface blended over pure black
// and pure white bounds every possible scene pixel.
const blend = (top: string, alpha: number, under: string): string =>
  '#' +
  rgb(top)
    .map((v, i) => Math.round(v * alpha + rgb(under)[i] * (1 - alpha)).toString(16).padStart(2, '0'))
    .join('')

const themeById = (id: string): AnimatedThemeDef => {
  const def = getAnimatedTheme(id)
  if (!def) throw new Error(`No animated theme "${id}"`)
  return def
}

const worstContrast = (fg: string, surface: string, alpha: number): number =>
  Math.min(...['#000000', '#ffffff'].map((under) => contrastRatio(fg, blend(surface, alpha, under))))

describe('animated themes', () => {
  it('offers between 10 and 20 themes with unique ids', () => {
    expect(ANIMATED_THEMES.length).toBeGreaterThanOrEqual(10)
    expect(ANIMATED_THEMES.length).toBeLessThanOrEqual(20)
    expect(new Set(ANIMATED_THEMES.map((def) => def.id)).size).toBe(ANIMATED_THEMES.length)
  })

  for (const def of ANIMATED_THEMES) {
    describe(def.id, () => {
      it('keeps text, headings and links readable over any scene (WCAG AA)', () => {
        expect(worstContrast(def.text, def.surface, def.surfaceAlpha)).toBeGreaterThanOrEqual(4.5)
        expect(worstContrast(def.heading, def.surface, def.surfaceAlpha)).toBeGreaterThanOrEqual(4.5)
        expect(worstContrast(def.link, def.surface, def.surfaceAlpha)).toBeGreaterThanOrEqual(4.5)
      })

      it('keeps highlighted text readable on its highlight wash', () => {
        const wash = blend(def.highlight, def.dark ? 0.35 : 0.5, def.surface)
        expect(contrastRatio(def.text, wash)).toBeGreaterThanOrEqual(4.5)
      })

      it('keeps button labels readable on the accent fill', () => {
        expect(contrastRatio(def.onAccent, def.accent)).toBeGreaterThanOrEqual(4.5)
      })

      it('has a scene, a menu label and a Preferences card', () => {
        expect(typeof SCENES[def.scene]).toBe('function')
        expect(getThemeLabelKey(def.id)).toBe(def.labelKey)
        expect(en.menu.theme[def.labelKey]).toBeTruthy()
        expect(prefThemes.find((theme) => theme.name === def.id)?.group).toBe('animated')
      })

      it('is classified by brightness and opens on its sky color', () => {
        expect(isDarkThemeId(def.id)).toBe(def.dark)
        expect(getThemeBackgroundColor(def.id)).toBe(def.sky)
      })
    })
  }

  it('only clears the window chrome while a scene is mounted', () => {
    const css = buildAnimatedThemeCss(themeById('starfall'))
    const transparentRules = css.split('}').filter((rule) => rule.includes('transparent !important'))
    expect(transparentRules.length).toBeGreaterThan(0)
    for (const rule of transparentRules) expect(rule).toContain('body.animated-scene')
  })

  it('adds the dark Prism sheet to dark themes only', () => {
    const dark = buildAnimatedThemeCss(themeById('starfall'))
    const light = buildAnimatedThemeCss(themeById('meadow-breeze'))
    expect(dark.length).toBeGreaterThan(light.length)
    expect(light).not.toContain('token')
  })
})
