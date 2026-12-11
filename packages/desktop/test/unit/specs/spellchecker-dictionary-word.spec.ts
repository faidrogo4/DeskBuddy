import { describe, it, expect } from 'vitest'
import { checkDictionaryWord } from 'common/dictionaryWord'

describe('checkDictionaryWord', () => {
  it('accepts a single word and trims surrounding whitespace', () => {
    expect(checkDictionaryWord('  DeskBuddy\n')).toEqual({ ok: true, word: 'DeskBuddy' })
    expect(checkDictionaryWord("o'clock")).toEqual({ ok: true, word: "o'clock" })
  })

  it('rejects empty input and inner whitespace', () => {
    expect(checkDictionaryWord('   ')).toEqual({ ok: false, problem: 'empty' })
    expect(checkDictionaryWord('two words')).toEqual({ ok: false, problem: 'spaces' })
    expect(checkDictionaryWord('tab\tbed')).toEqual({ ok: false, problem: 'spaces' })
  })

  it('measures the length limit in UTF-8 bytes, as Chromium does', () => {
    expect(checkDictionaryWord('a'.repeat(99)).ok).toBe(true)
    expect(checkDictionaryWord('a'.repeat(100))).toEqual({ ok: false, problem: 'tooLong' })
    // 34 × 3-byte characters = 102 bytes, though only 34 UTF-16 units.
    expect(checkDictionaryWord('語'.repeat(34))).toEqual({ ok: false, problem: 'tooLong' })
  })

  it('reports a word that is already saved, case-sensitively', () => {
    expect(checkDictionaryWord('Kubernetes', ['Kubernetes'])).toEqual({
      ok: false,
      problem: 'duplicate'
    })
    expect(checkDictionaryWord('kubernetes', ['Kubernetes']).ok).toBe(true)
  })
})
