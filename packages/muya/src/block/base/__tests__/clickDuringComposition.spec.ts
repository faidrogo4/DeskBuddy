// @vitest-environment happy-dom

import type Format from '../format';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Muya } from '../../../muya';

// A click's cursor work runs a frame later. When that frame comes late (a busy
// or hidden window) an IME can already be composing in the block, and
// re-rendering it then replaced the node being composed in, so the committed
// text never reached the block. The deferred work must wait for
// `compositionend`, which brings the block up to date itself.

const bootedHosts: HTMLElement[] = [];
let originalVersion: string | undefined;
let hadVersion = false;

beforeEach(() => {
    hadVersion = 'MUYA_VERSION' in window;
    originalVersion = window.MUYA_VERSION;
    window.MUYA_VERSION = 'test';
});

afterEach(() => {
    while (bootedHosts.length) {
        const host = bootedHosts.pop()!;
        host.remove();
    }
    document.getSelection()?.removeAllRanges();
    if (hadVersion)
        window.MUYA_VERSION = originalVersion as string;
    else
        delete (window as Partial<Window>).MUYA_VERSION;
});

function bootMuya(markdown: string): Muya {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const muya = new Muya(host, { markdown } as ConstructorParameters<typeof Muya>[1]);
    muya.init();
    bootedHosts.push(muya.domNode);
    return muya;
}

function firstBlock(muya: Muya): Format {
    const content = muya.editor.scrollPage!.firstContentInDescendant() as unknown as Format;
    muya.editor.activeContentBlock = content as never;
    return content;
}

function click(content: Format) {
    // `isMouseEvent` is `'x' in event`, and happy-dom nulls `target` after
    // dispatch, so forge both (see formatClickCursor.spec.ts).
    const event = new MouseEvent('click', { bubbles: true });
    const target = content.domNode!.querySelector('span') ?? content.domNode!;
    Object.defineProperty(event, 'target', { value: target, configurable: true });
    Object.assign(event, { x: 0, y: 0 });
    content.clickHandler(event);
}

function flushFrame(): Promise<void> {
    return new Promise(resolve => requestAnimationFrame(() => resolve()));
}

describe('a click\'s deferred cursor work during IME composition', () => {
    it('leaves a block that started composing before the frame alone', async () => {
        const muya = bootMuya('hello **world**\n');
        const content = firstBlock(muya);
        content.setCursor(5, 5);
        const update = vi.spyOn(content, 'update');
        const setCursor = vi.spyOn(content, 'setCursor');

        click(content);
        content.composeHandler(new Event('compositionstart'));
        await flushFrame();
        await flushFrame();

        expect(update).not.toHaveBeenCalled();
        expect(setCursor).not.toHaveBeenCalled();
    });

    it('still places the cursor when nothing is composing', async () => {
        const muya = bootMuya('hello **world**\n');
        const content = firstBlock(muya);
        content.setCursor(5, 5);
        const setCursor = vi.spyOn(content, 'setCursor');

        click(content);
        await flushFrame();

        await vi.waitFor(() => expect(setCursor).toHaveBeenCalled());
    });
});
