// @vitest-environment happy-dom

import type Format from '../block/base/format';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Muya } from '../muya';
import { findContentDOM } from '../selection/dom';
import { ImageEditTool } from '../ui/imageEditTool';
import { getBlock } from '../utils/dom';
import { getImageInfo } from '../utils/image';

// An inserted local image shows as a `![loading-<id>](path)` placeholder until
// `imageAction` resolves. Replacing the document in the meantime rebuilds the
// block tree — the desktop does this when the user leaves source-code mode —
// and the final image must still land in the rebuilt document instead of
// leaving the placeholder behind.

const hosts: HTMLElement[] = [];
let originalVersion: string | undefined;
let hadVersion = false;

beforeEach(() => {
    hadVersion = 'MUYA_VERSION' in window;
    originalVersion = window.MUYA_VERSION;
    window.MUYA_VERSION = 'test';
});

afterEach(() => {
    while (hosts.length)
        hosts.pop()!.remove();
    document.body.innerHTML = '';
    if (hadVersion)
        window.MUYA_VERSION = originalVersion as string;
    else
        delete (window as Partial<Window>).MUYA_VERSION;
});

function deferred() {
    let resolve: (value: string) => void = () => {};
    const promise = new Promise<string>((res) => {
        resolve = res;
    });

    return { promise, resolve };
}

function bootMuya(markdown: string, imageAction: () => Promise<string>): Muya {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const muya = new Muya(host, { markdown, imageAction } as ConstructorParameters<typeof Muya>[1]);
    muya.init();
    hosts.push(muya.domNode);

    return muya;
}

async function settle() {
    for (let i = 0; i < 5; i++)
        await new Promise(resolve => setTimeout(resolve, 0));
}

// What leaving source mode does: hand back the markdown, with an edit made
// there, so the whole tree is rebuilt.
function rebuildWithEdit(muya: Muya) {
    muya.flush();
    const replaced = muya.replaceContent(`${muya.getMarkdown().trimEnd()}\n\nedited in source mode\n`);
    expect(replaced).toBe(true);
}

describe('loading image placeholder survives a document rebuild', () => {
    it('image tool: swaps in the uploaded src after the tree was rebuilt', async () => {
        const upload = deferred();
        const imageAction = vi.fn(() => upload.promise);
        const muya = bootMuya('intro\n\n![]()\n', imageAction);
        const tool = new ImageEditTool(muya, { imageAction });

        const wrapper = muya.domNode.querySelector<HTMLElement>('.mu-inline-image')!;
        muya.eventCenter.emit('muya-image-selector', {
            block: getBlock(findContentDOM(wrapper)) as Format,
            reference: wrapper,
            imageInfo: getImageInfo(wrapper),
        });
        const input = tool.container!.querySelector<HTMLInputElement>('input.src')!;
        input.value = '/abs/shot.png';
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

        expect(imageAction).toHaveBeenCalledTimes(1);
        const [{ id }] = imageAction.mock.calls[0] as unknown as [{ id: string }];
        muya.flush();
        expect(muya.getMarkdown()).toContain(`![${id}](/abs/shot.png)`);

        rebuildWithEdit(muya);
        upload.resolve('assets/shot.png');
        await settle();
        muya.flush();

        const markdown = muya.getMarkdown();
        expect(markdown).toContain('![](assets/shot.png)');
        expect(markdown).toContain('edited in source mode');
        expect(markdown).not.toContain('loading-');
    });

    it('paste: swaps in the resolved src after the tree was rebuilt', async () => {
        const upload = deferred();
        const imageAction = vi.fn(() => upload.promise);
        const muya = bootMuya('first\n', imageAction);
        const first = muya.editor.scrollPage!.firstContentInDescendant()!;
        muya.editor.activeContentBlock = first;
        first.setCursor(5, 5, true);

        const pasted = muya.pasteImage('/abs/shot.png');
        await settle();
        expect(imageAction).toHaveBeenCalledTimes(1);

        rebuildWithEdit(muya);
        upload.resolve('assets/shot.png');
        await pasted;
        muya.flush();

        const markdown = muya.getMarkdown();
        expect(markdown).toContain('first![](assets/shot.png)');
        expect(markdown).toContain('edited in source mode');
        expect(markdown).not.toContain('loading-');
    });

    it('paste: leaves the document alone when the placeholder was deleted meanwhile', async () => {
        const upload = deferred();
        const imageAction = vi.fn(() => upload.promise);
        const muya = bootMuya('first\n', imageAction);
        const first = muya.editor.scrollPage!.firstContentInDescendant()!;
        muya.editor.activeContentBlock = first;
        first.setCursor(5, 5, true);

        const pasted = muya.pasteImage('/abs/shot.png');
        await settle();
        muya.replaceContent('first\n\nno image here\n');
        upload.resolve('assets/shot.png');
        await pasted;
        muya.flush();

        expect(muya.getMarkdown()).toBe('first\n\nno image here\n');
    });
});
