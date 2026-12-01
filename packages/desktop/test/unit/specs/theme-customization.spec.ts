import { describe, expect, it } from 'vitest'
import {
  CURATED_FONTS,
  SWATCHES,
  buildCustomizationCss,
  contrastRatio,
  getCuratedFontFamily,
  getReadingBackground,
  hasCustomization,
  readableOn,
  sanitizeCustomization
} from '@/util/themeCustomization'
import { getAnimatedTheme } from 'common/animatedThemes'

describe('theme customization', () => {
  describe('sanitizeCustomization', () => {
    it('keeps valid overrides and lowercases colors', () => {
      expect(sanitizeCustomization({ fontId: 'lora', textColor: '#ABCDEF' })).toEqual({
        fontId: 'lora',
        textColor: '#abcdef'
      })
    })

    it('drops unknown fonts, malformed colors and anything that could inject CSS', () => {
      expect(
        sanitizeCustomization({
          fontId: 'Comic Sans',
          textColor: 'red',
          accentColor: '#123',
          headingColor: '#000000; } body { display: none',
          backgroundColor: 42,
          extra: '#ffffff'
        })
      ).toEqual({})
    })

    it('treats non-objects as no customization', () => {
      expect(sanitizeCustomization(null)).toEqual({})
      expect(sanitizeCustomization('#ffffff')).toEqual({})
      expect(hasCustomization(undefined)).toBe(false)
      expect(hasCustomization({ accentColor: '#3152d4' })).toBe(true)
    })
  })

  describe('buildCustomizationCss', () => {
    it('emits nothing when there is nothing to override, so reset removes the sheet', () => {
      expect(buildCustomizationCss('light', {})).toBe('')
      expect(buildCustomizationCss('light', { fontId: 'lora' })).toBe('')
    })

    it('sets both the desktop and the @muyajs/core variables', () => {
      const css = buildCustomizationCss('light', { textColor: '#2f3e4e', accentColor: '#3152d4' })
      expect(css).toContain('--editorColor: #2f3e4e;')
      expect(css).toContain('--editor-color: #2f3e4e;')
      expect(css).toContain('--linkColor: #3152d4;')
      expect(css).toContain('--theme-color: #3152d4;')
    })

    it('picks a readable label color for primary buttons on the new accent', () => {
      expect(buildCustomizationCss('dark', { accentColor: '#f5b544' })).toContain(
        '--buttonPrimaryFontColor: #16181d;'
      )
      expect(buildCustomizationCss('light', { accentColor: '#3152d4' })).toContain(
        '--buttonPrimaryFontColor: #ffffff;'
      )
    })

    it('uses a lighter highlight wash on dark themes so text stays readable', () => {
      expect(buildCustomizationCss('dark', { highlightColor: '#ffe066' })).toContain('rgba(255, 224, 102, 0.35)')
      expect(buildCustomizationCss('light', { highlightColor: '#ffe066' })).toContain('rgba(255, 224, 102, 0.55)')
    })
  })

  describe('curated swatches', () => {
    it('offers link colors that meet WCAG AA on the default backgrounds of their kind', () => {
      for (const color of SWATCHES.accentColor.light) {
        expect(contrastRatio(color, '#ffffff'), color).toBeGreaterThanOrEqual(4.5)
      }
      for (const color of SWATCHES.accentColor.dark) {
        expect(contrastRatio(color, '#1e1f22'), color).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('offers text colors that read well on every background swatch of their kind', () => {
      for (const text of SWATCHES.textColor.light) {
        for (const background of SWATCHES.backgroundColor.light) {
          expect(contrastRatio(text, background), `${text} on ${background}`).toBeGreaterThanOrEqual(7)
        }
      }
      for (const text of SWATCHES.textColor.dark) {
        for (const background of SWATCHES.backgroundColor.dark) {
          expect(contrastRatio(text, background), `${text} on ${background}`).toBeGreaterThanOrEqual(7)
        }
      }
    })
  })

  it('resolves every curated font to a CSS family list', () => {
    for (const font of CURATED_FONTS) expect(getCuratedFontFamily(font.id)).toBeTruthy()
    expect(getCuratedFontFamily('nope')).toBeUndefined()
  })

  it('measures contrast against the surface text actually sits on', () => {
    expect(getReadingBackground('light')).toBe('#ffffff')
    expect(getReadingBackground('light', { backgroundColor: '#fbf7ef' })).toBe('#fbf7ef')
    expect(getReadingBackground('starfall')).toBe(getAnimatedTheme('starfall')?.surface)
  })

  it('chooses black or white text by contrast', () => {
    expect(readableOn('#ffffff')).toBe('#16181d')
    expect(readableOn('#151c36')).toBe('#ffffff')
  })
})
