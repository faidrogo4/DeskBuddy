// @vitest-environment happy-dom

import type Format from '../format';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Muya } from '../../../muya';

// Regression: the Backspace branch of `lineBreakAutoPair` trusted the
// editor's cached selection offset. `clickHandler` refreshes that cache a
// frame late, so the first Backspace after clicking into another block (split
// view switches panes this way) compared this block's text against an offset
// from the block the caret just left. When the lengths happened to line up it
// rebuilt the text from the wrong offset and deleted the wrong character.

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

function contents(muya: Muya): [Format, Format] {
    const first = muya.editor.scrollPage!.firstContentInDescendant() as unknown as Format;
    const second = first.nextContentInContext() as unknown as Format;
    return [first, second];
}

function cacheCaret(muya: Muya, block: Format, offset: number) {
    const point = { offset, block: block as never, path: block.path };
    muya.editor.selection.setSelection(point, { ...point });
}

function backspace(): InputEvent {
    return new InputEvent('input', { inputType: 'deleteContentBackward' });
}

describe('content.autoPair Backspace with a stale cached selection', () => {
    it('keeps the browser\'s deletion when the cache points at another block', () => {
        const muya = bootMuya('Alph\n\nab\nc\n');
        const [first, second] = contents(muya);
        expect(second.text).toBe('ab\nc');

        // The cached caret is still at the end of "Alph" (offset 4), which is
        // also the length of "ab\nc" — the coincidence that used to bite.
        cacheCaret(muya, first, 4);

        const result = second.autoPair(backspace(), 'a\nc', { offset: 1 }, { offset: 1 });

        expect(result.text).toBe('a\nc');
    });

    it('still restores the soft line break when the cache is this block\'s', () => {
        const muya = bootMuya('Alph\n\nab\nc\n');
        const [, second] = contents(muya);
        cacheCaret(muya, second, 4);
        // Backspacing the "c" after a soft break: Chromium also drops the
        // trailing newline, and this branch puts it back.
        const start = { offset: 2 };
        const end = { offset: 2 };

        const result = second.autoPair(backspace(), 'ab', start, end);

        expect(result.text).toBe('ab\n');
        expect(start.offset).toBe(3);
    });
});
