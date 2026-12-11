// Chromium rejects custom-dictionary words over this many UTF-8 bytes
// (MAX_CUSTOM_DICTIONARY_WORD_BYTES in spellcheck_custom_dictionary.cc).
const MAX_WORD_BYTES = 99

export type DictionaryWordProblem = 'empty' | 'spaces' | 'tooLong' | 'duplicate'

export type DictionaryWordCheck =
  | { ok: true; word: string }
  | { ok: false; problem: DictionaryWordProblem }

/**
 * Checks a word typed by the user before it goes into the custom dictionary.
 * Chromium stores whole words only, so anything with whitespace would never
 * match text in the editor.
 */
export const checkDictionaryWord = (
  input: string,
  existingWords: Iterable<string> = []
): DictionaryWordCheck => {
  const word = input.trim()
  if (!word) return { ok: false, problem: 'empty' }
  if (/\s/.test(word)) return { ok: false, problem: 'spaces' }
  if (new TextEncoder().encode(word).length > MAX_WORD_BYTES) {
    return { ok: false, problem: 'tooLong' }
  }
  for (const existing of existingWords) {
    if (existing === word) return { ok: false, problem: 'duplicate' }
  }
  return { ok: true, word }
}
