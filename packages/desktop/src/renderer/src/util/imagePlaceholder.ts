import { encodeImageSrc } from '@muyajs/core'

export interface ImagePlaceholderEdit {
  start: number
  end: number
  text: string
}

// Muya writes the placeholder's src through `encodeImageSrc`, so the src holds
// no raw space or parenthesis and the first `)` after an optional quoted title
// closes the link.
const PLACEHOLDER_TAIL = /^\(([^\s)]*)(\s+"(?:[^"\\]|\\.)*")?\)/

/**
 * Find the `![<id>](src "title")` placeholder muya shows while an image is
 * being copied or uploaded, and build the link that replaces it once the
 * image has its final src. Offsets index into `markdown`; `null` when the
 * placeholder is gone, e.g. the user deleted it meanwhile.
 */
export const replaceImagePlaceholder = (
  markdown: string,
  id: string,
  alt: string,
  src: string
): ImagePlaceholderEdit | null => {
  const head = `![${id}]`
  const start = markdown.indexOf(`${head}(`)
  if (start === -1) return null
  const tail = PLACEHOLDER_TAIL.exec(markdown.slice(start + head.length))
  if (!tail) return null
  const title = tail[2] ?? ''
  return {
    start,
    end: start + head.length + tail[0].length,
    text: `![${alt}](${encodeImageSrc(src)}${title})`
  }
}
