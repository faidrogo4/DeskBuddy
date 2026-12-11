import { describe, it, expect, vi, afterEach } from 'vitest'
import os from 'os'
import path from 'path'
import fs from 'fs'
import { EventEmitter } from 'events'

// Main-process slice: instantiate the real `Keybindings` against a temp config
// dir and a fake window, then verify that saving new user keybindings applies
// them live (re-registers shortcuts) rather than only persisting to disk.

const { register, unregister } = vi.hoisted(() => ({
  register: vi.fn(),
  unregister: vi.fn()
}))

vi.mock('electron', () => ({
  shell: { openPath: vi.fn(), openExternal: vi.fn() }
}))

vi.mock('@hfelix/electron-localshortcut', () => ({
  electronLocalshortcut: {
    register,
    unregister,
    setKeyboardLayout: vi.fn()
  },
  isValidElectronAccelerator: () => true
}))

vi.mock('main_renderer/keyboard', () => ({
  getKeyboardInfo: () => ({ layout: {}, keymap: {} }),
  keyboardLayoutMonitor: { addListener: vi.fn() }
}))

import Keybindings from 'main_renderer/keyboard/shortcutHandler'

type CommandManagerArg = ConstructorParameters<typeof Keybindings>[0]
type AppEnvironmentArg = ConstructorParameters<typeof Keybindings>[1]
type WinArg = Parameters<Keybindings['registerEditorKeyHandlers']>[0]

const tmpDirs: string[] = []

// Returns the callback the shortcut library was given for `accelerator`.
const registeredCallback = (accelerator: string): (() => boolean) => {
  const call = register.mock.calls.find((args) => args[1] === accelerator)
  if (!call) throw new Error(`${accelerator} was not registered`)
  return call[2]
}

const makeWin = (destroyed = false) =>
  ({ isDestroyed: () => destroyed, webContents: new EventEmitter() }) as unknown as WinArg

const makeKeybindings = () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-keybindings-'))
  tmpDirs.push(userDataPath)
  const commandManager = {
    has: () => true,
    execute: vi.fn()
  } as unknown as CommandManagerArg
  const appEnvironment = {
    paths: { userDataPath },
    isDevMode: false
  } as unknown as AppEnvironmentArg
  return new Keybindings(commandManager, appEnvironment)
}

afterEach(() => {
  register.mockClear()
  unregister.mockClear()
  for (const dir of tmpDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('Keybindings.setUserKeybindings live re-registration (#3681)', () => {
  it('re-registers shortcuts on open windows so changes apply without a restart', async() => {
    const kb = makeKeybindings()
    const win = makeWin()
    register.mockClear()
    unregister.mockClear()

    const NEW_ACCEL = 'CmdOrCtrl+Alt+Shift+S'
    await kb.setUserKeybindings(new Map([['file.save', NEW_ACCEL]]), [win])

    // The active key map reflects the new binding immediately.
    expect(kb.getAccelerator('file.save')).toBe(NEW_ACCEL)
    // The changed accelerator is registered live on the open window.
    expect(register).toHaveBeenCalledWith(win, NEW_ACCEL, expect.any(Function))
    // The previously registered accelerators were torn down first.
    expect(unregister).toHaveBeenCalled()
  })

  it('skips destroyed windows', async() => {
    const kb = makeKeybindings()
    const win = makeWin(true)
    register.mockClear()

    await kb.setUserKeybindings(new Map([['file.save', 'CmdOrCtrl+Alt+Shift+S']]), [win])

    expect(register).not.toHaveBeenCalled()
  })
})

describe('zoom shortcut aliases', () => {
  it('routes both plus and equals to the existing zoom command', () => {
    const kb = makeKeybindings()
    const win = makeWin()
    kb.keys = new Map([['window.zoomIn', 'Ctrl+Plus'], ['window.zoomOut', 'Ctrl+-']])
    kb.registerEditorKeyHandlers(win)
    for (const accelerator of ['Ctrl+Plus', 'Ctrl+=']) {
      expect(registeredCallback(accelerator)()).toBe(true)
      expect(kb.commandManager.execute).toHaveBeenLastCalledWith('window.zoomIn', win)
    }
  })

  it('keeps an explicitly assigned equals shortcut with its own command', () => {
    const kb = makeKeybindings()
    const win = makeWin()
    kb.keys = new Map([['window.zoomIn', 'Ctrl+Plus'], ['file.save', 'Ctrl+=']])
    kb.registerEditorKeyHandlers(win)
    const equals = register.mock.calls.filter((call) => call[1] === 'Ctrl+=')
    expect(equals).toHaveLength(1)
    equals[0][2]()
    expect(kb.commandManager.execute).toHaveBeenLastCalledWith('file.save', win)
  })

  it('removes the old alias when zoom is rebound', async() => {
    const kb = makeKeybindings()
    const win = makeWin()
    kb.keys = new Map([['window.zoomIn', 'Ctrl+Plus']])
    await kb.setUserKeybindings(new Map([['window.zoomIn', 'Ctrl+9']]), [win])
    expect(unregister).toHaveBeenCalledWith(win, 'Ctrl+=')
    expect(register).not.toHaveBeenCalledWith(win, 'Ctrl+=', expect.any(Function))
    expect(register).toHaveBeenCalledWith(win, 'Ctrl+9', expect.any(Function))
  })

  it('does not retain an alias after zoom is disabled', async() => {
    const kb = makeKeybindings()
    const win = makeWin()
    kb.keys = new Map([['window.zoomIn', 'Ctrl+Plus']])
    await kb.setUserKeybindings(new Map([['window.zoomIn', '']]), [win])
    expect(unregister).toHaveBeenCalledWith(win, 'Ctrl+=')
    expect(register).not.toHaveBeenCalledWith(win, 'Ctrl+=', expect.any(Function))
  })
})

describe('Shift+digit shortcuts', () => {
  type Input = Partial<Electron.Input>
  const keyDown = (win: WinArg, input: Input) => {
    const event = { preventDefault: vi.fn() }
    const full = {
      type: 'keyDown',
      control: false,
      meta: false,
      alt: false,
      shift: false,
      isComposing: false,
      ...input
    }
    win.webContents.emit('before-input-event', event, full)
    return event
  }

  it('matches Ctrl+Shift+0 on the physical key, whatever character it produces', () => {
    const kb = makeKeybindings()
    const win = makeWin()
    kb.keys = new Map([['paragraph.paragraph', 'Ctrl+Shift+0']])
    kb.registerEditorKeyHandlers(win)

    // The library can never match a shifted digit, so it must not be handed one.
    expect(register).not.toHaveBeenCalledWith(win, 'Ctrl+Shift+0', expect.any(Function))

    for (const key of [')', '=', 'à']) {
      const event = keyDown(win, { key, code: 'Digit0', control: true, shift: true })
      expect(event.preventDefault).toHaveBeenCalled()
      expect(kb.commandManager.execute).toHaveBeenLastCalledWith('paragraph.paragraph', win)
    }
  })

  it('ignores the same digit without Shift, with other modifiers, or while composing', () => {
    const kb = makeKeybindings()
    const win = makeWin()
    kb.keys = new Map([['paragraph.paragraph', 'Ctrl+Shift+0']])
    kb.registerEditorKeyHandlers(win)

    keyDown(win, { key: '0', code: 'Digit0', control: true })
    keyDown(win, { key: ')', code: 'Digit0', control: true, shift: true, alt: true })
    keyDown(win, { key: ')', code: 'Digit0', control: true, shift: true, isComposing: true })
    keyDown(win, { key: ')', code: 'Digit0', control: true, shift: true, type: 'keyUp' })
    keyDown(win, { key: ')', code: 'Numpad0', control: true, shift: true })
    expect(kb.commandManager.execute).not.toHaveBeenCalled()
  })

  it('suppresses a character-based match on the same keystroke', () => {
    const kb = makeKeybindings()
    const win = makeWin()
    // On a German layout Shift+0 produces `=`, so the library would also match `Ctrl+=`.
    kb.keys = new Map([['paragraph.paragraph', 'Ctrl+Shift+0'], ['window.zoomIn', 'Ctrl+=']])
    kb.registerEditorKeyHandlers(win)
    const zoom = registeredCallback('Ctrl+=')

    keyDown(win, { key: '=', code: 'Digit0', control: true, shift: true })
    expect(zoom()).toBe(true)
    expect(kb.commandManager.execute).toHaveBeenCalledTimes(1)
    expect(kb.commandManager.execute).toHaveBeenLastCalledWith('paragraph.paragraph', win)

    // A later keystroke that isn't a Shift+digit shortcut runs normally.
    keyDown(win, { key: '=', code: 'Equal', control: true })
    zoom()
    expect(kb.commandManager.execute).toHaveBeenLastCalledWith('window.zoomIn', win)
  })

  it('keeps Alt+digit text styles on the library path', () => {
    const kb = makeKeybindings()
    const win = makeWin()
    kb.keys = new Map([['format.text-style-1', 'Alt+1']])
    kb.registerEditorKeyHandlers(win)
    registeredCallback('Alt+1')()
    expect(kb.commandManager.execute).toHaveBeenLastCalledWith('format.text-style-1', win)
  })

  it('stops matching once the shortcut is rebound', async() => {
    const kb = makeKeybindings()
    const win = makeWin()
    kb.keys = new Map([['paragraph.paragraph', 'Ctrl+Shift+0']])
    kb.registerEditorKeyHandlers(win)
    await kb.setUserKeybindings(new Map([['paragraph.paragraph', 'Ctrl+Shift+9']]), [win])

    keyDown(win, { key: ')', code: 'Digit0', control: true, shift: true })
    expect(kb.commandManager.execute).not.toHaveBeenCalledWith('paragraph.paragraph', win)
    keyDown(win, { key: '(', code: 'Digit9', control: true, shift: true })
    expect(kb.commandManager.execute).toHaveBeenLastCalledWith('paragraph.paragraph', win)
  })
})
