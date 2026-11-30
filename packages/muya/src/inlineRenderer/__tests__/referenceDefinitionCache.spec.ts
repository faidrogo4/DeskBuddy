// @vitest-environment happy-dom

import type Content from '../../block/base/content';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Muya } from '../../muya';

// `collectReferenceDefinitions` caches the labels per state version so opening
// a document no longer rescans it once per rendered block. These pin down that
// the cache never serves labels from an older version of the document.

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

function leaves(muya: Muya): Content[] {
    const result: Content[] = [];
    let leaf = muya.editor.scrollPage!.firstContentInDescendant() as Content | null;
    while (leaf) {
        result.push(leaf);
        leaf = leaf.nextContentInContext() as Content | null;
    }
    return result;
}

const linkHref = (muya: Muya) => muya.domNode.querySelector('a')?.getAttribute('href');

describe('reference definition cache', () => {
    it('resolves `[text][ref]` from a definition elsewhere in the document', () => {
        const muya = boot('[text][ref]\n\n[ref]: https://example.com/one\n');
        expect(linkHref(muya)).toBe('https://example.com/one');
    });

    it('reuses the labels while the document is unchanged and rebuilds them after an edit', () => {
        const muya = boot('[text][ref]\n\n[ref]: https://example.com/one\n');
        const renderer = muya.editor.inlineRenderer;

        const first = renderer.collectReferenceDefinitions();
        expect(renderer.collectReferenceDefinitions()).toBe(first);

        const [, definition] = leaves(muya);
        definition!.text = '[ref]: https://example.com/two';
        muya.flush();

        const second = renderer.collectReferenceDefinitions();
        expect(second).not.toBe(first);
        expect(second.get('ref')?.href).toBe('https://example.com/two');
    });

    it('renders the updated target once the linking block is re-rendered', () => {
        const muya = boot('[text][ref]\n\n[ref]: https://example.com/one\n');
        const [link, definition] = leaves(muya);

        definition!.text = '[ref]: https://example.com/two';
        muya.flush();
        // Setting `text` records the edit; `update` is what re-renders a block.
        link!.update();

        expect(linkHref(muya)).toBe('https://example.com/two');
    });
});
