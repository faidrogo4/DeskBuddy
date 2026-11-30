// @vitest-environment happy-dom

/// <reference types="vite/client" />

import type Content from '../../block/base/content';
import type { TState } from '../types';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Muya } from '../../muya';

// JSONState hands its live `_state` to `getMarkdown` and to `json-change`
// listeners (as `prevDoc` / `doc`) instead of deep-cloning the document on
// every keystroke. That is only safe while the state is never mutated in place:
// these tests pin that down.

const hosts: HTMLElement[] = [];
beforeEach(() => {
    window.MUYA_VERSION = 'test';
});
afterEach(() => {
    while (hosts.length)
        hosts.pop()!.remove();
    document.getSelection()?.removeAllRanges();
});

function boot(md: string): Muya {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const muya = new Muya(host, { markdown: md } as ConstructorParameters<typeof Muya>[1]);
    muya.init();
    hosts.push(muya.domNode);
    return muya;
}

const fixtures = Object.entries(import.meta.glob<string>(
    '../../../test/spec/fixtures/deskbuddy-round-trip/**/*.md',
    { query: '?raw', import: 'default', eager: true },
)).map(([file, markdown]) => [file.split('deskbuddy-round-trip/')[1]!, markdown] as const);

describe('getMarkdown reads the live state without changing it', () => {
    it.each(fixtures)('%s', (_name, markdown) => {
        const muya = boot(markdown);
        const before = JSON.stringify(muya.getState());

        const first = muya.getMarkdown();
        const second = muya.getMarkdown();

        expect(JSON.stringify(muya.getState())).toBe(before);
        expect(second).toBe(first);
    });
});

describe('json-change snapshots stay intact after later edits', () => {
    it('keeps every prevDoc / doc exactly as it was emitted', () => {
        const muya = boot('# Title\n\nfirst paragraph\n\n- one\n- two\n\nlast paragraph\n');
        const emitted: { prevDoc: TState[]; doc: TState[]; prevJson: string; docJson: string }[] = [];
        muya.eventCenter.on('json-change', ({ prevDoc, doc }: { prevDoc: TState[]; doc: TState[] }) => {
            emitted.push({ prevDoc, doc, prevJson: JSON.stringify(prevDoc), docJson: JSON.stringify(doc) });
        });

        const leaves: Content[] = [];
        let leaf = muya.editor.scrollPage!.firstContentInDescendant() as Content | null;
        while (leaf) {
            leaves.push(leaf);
            leaf = leaf.nextContentInContext() as Content | null;
        }
        expect(leaves.length).toBeGreaterThanOrEqual(5);

        for (const [i, content] of leaves.entries()) {
            content.text = `${content.text} edit${i}`;
            muya.flush();
        }

        expect(emitted.length).toBe(leaves.length);
        for (const { prevDoc, doc, prevJson, docJson } of emitted) {
            expect(JSON.stringify(prevDoc)).toBe(prevJson);
            expect(JSON.stringify(doc)).toBe(docJson);
            expect(prevJson).not.toBe(docJson);
        }
    });

    it('undo and redo still restore the exact text after shared snapshots', () => {
        const original = '# Title\n\nfirst paragraph\n\n- one\n- two\n';
        const muya = boot(original);
        const initial = muya.getMarkdown();

        let leaf = muya.editor.scrollPage!.firstContentInDescendant() as Content | null;
        let i = 0;
        while (leaf) {
            leaf.text = `${leaf.text} edit${i++}`;
            muya.flush();
            // Separate undo entries: the history coalesces edits inside its delay.
            (muya.editor.history as unknown as { _lastRecorded: number })._lastRecorded = 0;
            leaf = leaf.nextContentInContext() as Content | null;
        }
        const edited = muya.getMarkdown();
        expect(edited).not.toBe(initial);

        for (let n = 0; n < 20 && muya.getMarkdown() !== initial; n++)
            muya.undo();
        expect(muya.getMarkdown()).toBe(initial);

        for (let n = 0; n < 20 && muya.getMarkdown() !== edited; n++)
            muya.redo();
        expect(muya.getMarkdown()).toBe(edited);
    });
});
