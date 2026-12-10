import { describe, expect, it } from 'vitest'
import { replaceImagePlaceholder } from '../../../src/renderer/src/util/imagePlaceholder'

const apply = (markdown: string, edit: ReturnType<typeof replaceImagePlaceholder>): string =>
  edit ? markdown.slice(0, edit.start) + edit.text + markdown.slice(edit.end) : markdown

describe('replaceImagePlaceholder', () => {
  it('swaps the placeholder link and leaves the rest of the line alone', () => {
    const markdown = 'see ![loading-mu-4](/tmp/shot.png) and (this) too\n'
    const edit = replaceImagePlaceholder(markdown, 'loading-mu-4', 'shot', 'assets/abc.png')
    expect(apply(markdown, edit)).toBe('see ![shot](assets/abc.png) and (this) too\n')
  })

  it('keeps the title the placeholder carried', () => {
    const markdown = '![loading-mu-4](/tmp/shot.png "A (quoted) \\"title\\"")\n'
    const edit = replaceImagePlaceholder(markdown, 'loading-mu-4', '', 'assets/abc.png')
    expect(apply(markdown, edit)).toBe('![](assets/abc.png "A (quoted) \\"title\\"")\n')
  })

  it('encodes the final src the way the WYSIWYG editor writes it', () => {
    const markdown = '![loading-mu-4](/tmp/my%20shot.png)'
    const edit = replaceImagePlaceholder(markdown, 'loading-mu-4', '', 'assets/my shot (1).png')
    expect(apply(markdown, edit)).toBe('![](assets/my%20shot%20%281%29.png)')
  })

  it('does not mistake a longer id for the one asked for', () => {
    const markdown = '![loading-mu-40](/a.png) ![loading-mu-4](/b.png)'
    const edit = replaceImagePlaceholder(markdown, 'loading-mu-4', '', 'b2.png')
    expect(apply(markdown, edit)).toBe('![loading-mu-40](/a.png) ![](b2.png)')
  })

  it('returns null once the placeholder is gone', () => {
    expect(replaceImagePlaceholder('no image', 'loading-mu-4', '', 'x.png')).toBeNull()
  })
})
