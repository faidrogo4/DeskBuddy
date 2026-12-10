import { nativeImage, type NativeImage } from 'electron'

/** Logical size of the dot, in DIPs; drawn at 2x so it stays crisp on HiDPI. */
const SWATCH_SIZE = 12
const SCALE = 2

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

const parseHex = (color: string): [number, number, number] | null => {
  const digits = HEX.exec(color.trim())?.[1]
  if (!digits) return null
  const hex = digits.length === 3 ? [...digits].map((c) => c + c).join('') : digits
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

/**
 * A filled, anti-aliased circle as premultiplied BGRA pixels, the layout
 * `nativeImage.createFromBitmap` takes. Null for anything but `#rgb` or
 * `#rrggbb`, which is all the preferences colour picker produces.
 */
export const swatchBitmap = (color: string, size: number): Buffer | null => {
  const rgb = parseHex(color)
  if (!rgb) return null
  const [r, g, b] = rgb
  const pixels = Buffer.alloc(size * size * 4)
  const radius = size / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x + 0.5 - radius, y + 0.5 - radius)
      // One pixel of falloff at the rim.
      const alpha = Math.max(0, Math.min(1, radius - distance + 0.5))
      const i = (y * size + x) * 4
      pixels[i] = Math.round(b * alpha)
      pixels[i + 1] = Math.round(g * alpha)
      pixels[i + 2] = Math.round(r * alpha)
      pixels[i + 3] = Math.round(255 * alpha)
    }
  }
  return pixels
}

/**
 * A dot in the style's colour for its menu item: native menus cannot colour
 * their labels, so this is how "Notification green" looks green in the menu.
 */
export const textStyleSwatch = (color: string | null): NativeImage | undefined => {
  if (!color) return undefined
  const size = SWATCH_SIZE * SCALE
  const pixels = swatchBitmap(color, size)
  return pixels
    ? nativeImage.createFromBitmap(pixels, { width: size, height: size, scaleFactor: SCALE })
    : undefined
}
