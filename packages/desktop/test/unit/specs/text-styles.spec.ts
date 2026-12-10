import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import {
  MAX_TEXT_STYLES,
  newTextStyleId,
  readTextStyles,
  textStyleCss,
  textStyleSlot,
  type TextStyle
} from 'common/textStyles'
import {
  addTextStyle,
  moveTextStyle,
  removeTextStyle,
  TEXT_STYLE_COLORS,
  updateTextStyle
} from '@/prefComponents/textStyles/textStyleList'
import { applyTextStyle, type SelectionLike, type StylableBlock } from '@/util/textStyleEdit'
import { isEqualAccelerator } from 'common/keybinding'

const createFromBitmap = vi.fn((_pixels: Buffer, size: object) => ({ kind: 'swatch', size }))
const emit = vi.fn()
vi.mock('electron', () => ({ nativeImage: { createFromBitmap }, ipcMain: { emit } }))

const { getTextStyleMenuItems } = await import('main_renderer/menu/actions/format')
const { swatchBitmap } = await import('main_renderer/menu/textStyleSwatch')
const { default: keybindingsWindows } = await import('main_renderer/keyboard/keybindingsWindows')
const { default: keybindingsLinux } = await import('main_renderer/keyboard/keybindingsLinux')
const { default: keybindingsDarwin } = await import('main_renderer/keyboard/keybindingsDarwin')

const green: TextStyle = {
  id: 'notification-green',
  name: 'Notification green',
  color: '#2e9d4f',
  bold: true,
  italic: false,
  underline: false,
  size: 'normal'
}

describe('common/textStyles', () => {
  it('keeps only well-formed styles from a stored preference', () => {
    expect(readTextStyles(undefined)).toEqual([])
    expect(readTextStyles([green, { ...green, id: 'Bad Id' }, { ...green, size: 'huge' }, null])).toEqual([
      green
    ])
  })

  it('reads reactive store state into data IPC can clone', () => {
    const stored = reactive([green, { ...green, id: 'extra', unknown: 1 }])
    expect(() => structuredClone(stored[0])).toThrow()
    const read = readTextStyles(stored)
    expect(structuredClone(read)).toEqual([green, { ...green, id: 'extra' }])
  })

  it('makes a class-safe id from the name that no other style uses', () => {
    expect(newTextStyleId('Notification green', [])).toBe('notification-green')
    expect(newTextStyleId('Notification green', ['notification-green'])).toBe('notification-green-2')
    expect(newTextStyleId('  Überfällig!  ', [])).toBe('uberfallig')
    expect(newTextStyleId('提醒', [])).toBe('style')
  })

  it('maps command ids to shortcut slots', () => {
    expect(textStyleSlot('format.text-style-1')).toBe(1)
    expect(textStyleSlot('format.text-style-9')).toBe(9)
    expect(textStyleSlot('format.text-style-0')).toBeNull()
    expect(textStyleSlot('format.strong')).toBeNull()
  })

  it('writes one rule per style, scoped when asked', () => {
    const big: TextStyle = { ...green, id: 'big', color: null, bold: false, italic: true, underline: true, size: 'larger' }
    expect(textStyleCss([green, big], '.editor-component')).toBe(
      '.editor-component span.textstyle-notification-green { color: #2e9d4f; font-weight: 700; }\n' +
        '.editor-component span.textstyle-big { font-style: italic; text-decoration: underline; font-size: 1.45em; }'
    )
  })

  it('drops a colour that could break out of the stylesheet', () => {
    const hostile = { ...green, color: 'red; } body { display: none' }
    expect(textStyleCss([hostile])).toBe('span.textstyle-notification-green { font-weight: 700; }')
  })
})

describe('the preferences list', () => {
  it('adds a bold style named as typed, in a colour not yet used', () => {
    const [style] = addTextStyle([], '  Waiting on  ')
    expect(style).toEqual({
      id: 'waiting-on',
      name: 'Waiting on',
      color: TEXT_STYLE_COLORS[0],
      bold: true,
      italic: false,
      underline: false,
      size: 'normal'
    })
    expect(addTextStyle([green], 'Urgent')[1]?.color).toBe(TEXT_STYLE_COLORS[1])
  })

  it('adds nothing for a blank name or past the limit', () => {
    expect(addTextStyle([green], '   ')).toEqual([green])
    const full = Array.from({ length: MAX_TEXT_STYLES }, (_, i) => ({ ...green, id: `s${i}` }))
    expect(addTextStyle(full, 'One more')).toHaveLength(MAX_TEXT_STYLES)
  })

  it('renames a style without changing the id text is marked with', () => {
    const [renamed] = updateTextStyle([green], 0, { name: 'Heads up' })
    expect(renamed).toEqual({ ...green, name: 'Heads up' })
  })

  it('moves and removes styles, returning new arrays', () => {
    const a = { ...green, id: 'a' }
    const b = { ...green, id: 'b' }
    const c = { ...green, id: 'c' }
    const list = [a, b, c]
    expect(moveTextStyle(list, 2, -1).map((s) => s.id)).toEqual(['a', 'c', 'b'])
    expect(moveTextStyle(list, 0, -1).map((s) => s.id)).toEqual(['a', 'b', 'c'])
    expect(removeTextStyle(list, 1).map((s) => s.id)).toEqual(['a', 'c'])
    expect(list.map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('applyTextStyle', () => {
  const blockWith = (text: string, blockName = 'paragraph.content', parent = 'paragraph') => {
    const block: StylableBlock & { cursor?: [number, number] } = {
      blockName,
      text,
      parent: { blockName: parent },
      setCursor(begin: number, end: number) {
        block.cursor = [begin, end]
      }
    }
    return block
  }
  const select = (block: StylableBlock, anchor: number, focus: number): SelectionLike => ({
    anchor: { offset: anchor, block },
    focus: { offset: focus },
    isSelectionInSameBlock: true
  })

  it('styles the selection with the style in the given slot', () => {
    const block = blockWith('Call the plumber')
    expect(applyTextStyle(select(block, 16, 9), { slot: 1 }, [green])).toBe(true)
    expect(block.text).toBe('Call the <span class="textstyle-notification-green">plumber</span>')
  })

  it('keeps an ATX heading marker outside the span', () => {
    const block = blockWith('## Plan', 'atxheading.content', 'atx-heading')
    applyTextStyle(select(block, 0, 7), { slot: 1 }, [green])
    expect(block.text).toBe('## <span class="textstyle-notification-green">Plan</span>')
  })

  it('leaves code, cross-block selections and empty slots alone', () => {
    const code = blockWith('let x', 'codeblock.content', 'code-block')
    expect(applyTextStyle(select(code, 0, 5), { slot: 1 }, [green])).toBe(false)
    const block = blockWith('Call the plumber')
    expect(applyTextStyle({ ...select(block, 0, 4), isSelectionInSameBlock: false }, { slot: 1 }, [green])).toBe(false)
    expect(applyTextStyle(select(block, 0, 4), { slot: 2 }, [green])).toBe(false)
    expect(block.text).toBe('Call the plumber')
  })
})

describe('the Text Style menu', () => {
  const accelerators: Record<string, string> = { 'format.text-style-1': 'Alt+1' }
  const items = (styles: TextStyle[]) => getTextStyleMenuItems(styles, (id) => accelerators[id] ?? null)

  it('lists each style with its shortcut and colour, then remove and edit', () => {
    const urgent = { ...green, id: 'urgent', name: 'Urgent', color: null }
    const menu = items([green, urgent])
    expect(menu.map((item) => item.label ?? item.type)).toEqual([
      'Notification green',
      'Urgent',
      'separator',
      'Remove Text Style',
      'Edit Text Styles...'
    ])
    expect(menu[0]?.accelerator).toBe('Alt+1')
    expect(menu[1]?.accelerator).toBeUndefined()
    expect(menu[0]?.icon).toMatchObject({ kind: 'swatch' })
    expect(menu[1]?.icon).toBeUndefined()
  })

  it('tells the focused editor which slot or action was picked', () => {
    const win = { webContents: { send: vi.fn() } }
    const [apply, , remove, edit] = items([green])
    apply?.click?.({} as never, win as never, {} as never)
    remove?.click?.({} as never, win as never, {} as never)
    expect(win.webContents.send.mock.calls).toEqual([
      ['mt::editor-text-style', { slot: 1 }],
      ['mt::editor-text-style', 'clear']
    ])
    edit?.click?.({} as never, win as never, {} as never)
    expect(emit).toHaveBeenCalledWith('app-create-settings-window', 'text-styles')
  })

  it('says there are no styles yet and disables Remove', () => {
    const menu = items([])
    expect(menu[0]).toMatchObject({ label: 'No Text Styles Yet', enabled: false })
    expect(menu.find((item) => item.id === 'removeTextStyleMenuItem')?.enabled).toBe(false)
  })
})

describe('swatchBitmap', () => {
  it('draws an opaque dot in the colour, transparent at the corners', () => {
    const size = 24
    const pixels = swatchBitmap('#2e9d4f', size) ?? Buffer.alloc(0)
    const pixel = (x: number, y: number) => [...pixels.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)]
    expect(pixel(12, 12)).toEqual([0x4f, 0x9d, 0x2e, 255])
    expect(pixel(0, 0)).toEqual([0, 0, 0, 0])
    expect(swatchBitmap('#abc', 2)).not.toBeNull()
    expect(swatchBitmap('green', 24)).toBeNull()
  })
})

describe('text style shortcuts', () => {
  const PLATFORMS = [
    ['Windows', keybindingsWindows],
    ['Linux', keybindingsLinux],
    ['Darwin', keybindingsDarwin]
  ] as const

  for (const [name, map] of PLATFORMS) {
    it(`has a free default for every slot on ${name}`, () => {
      for (let slot = 1; slot <= MAX_TEXT_STYLES; slot++) {
        const accelerator = map.get(`format.text-style-${slot}`)
        expect(accelerator, `slot ${slot}`).toMatch(new RegExp(`\\+${slot}$`))
        // Shift changes the digit to a symbol before the shortcut matcher sees it.
        expect(accelerator).not.toMatch(/Shift/)
        const clashes = [...map].filter(
          ([id, other]) => id !== `format.text-style-${slot}` && other && isEqualAccelerator(other, accelerator ?? '')
        )
        expect(clashes, `slot ${slot}`).toEqual([])
      }
    })
  }
})
