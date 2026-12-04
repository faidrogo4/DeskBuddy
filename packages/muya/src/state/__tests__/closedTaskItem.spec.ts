import type { IBulletListState, ITaskListItemState, ITaskListState } from '../types';
import { describe, expect, it } from 'vitest';
import { MarkdownToState } from '../markdownToState';
import ExportMarkdown from '../stateToMarkdown';

const OPTIONS = {
    footnote: false,
    texMathDollars: false,
    texMathGfm: false,
    texMathSingleBackslash: false,
    texMathDoubleBackslash: false,
    trimUnnecessaryCodeBlockEmptyLines: false,
    frontMatter: false,
};

function parseMarkdown(md: string) {
    return new MarkdownToState(OPTIONS).generate(md);
}

function roundTrip(md: string): string {
    return new ExportMarkdown({ listIndentation: 1 }).generate(parseMarkdown(md));
}

function itemText(item: ITaskListItemState): string {
    const paragraph = item.children[0] as { text?: string } | undefined;
    return paragraph?.text ?? '';
}

describe('closed-out task items (`- [-]`)', () => {
    it('parses `[-]` as an unchecked task item marked closed', () => {
        const states = parseMarkdown('- [ ] Open\n- [-] Dropped\n- [x] Done\n');
        expect(states).toHaveLength(1);

        const list = states[0] as ITaskListState;
        expect(list.name).toBe('task-list');
        const [open, closed, done] = list.children;
        expect(open!.meta).toEqual({ checked: false });
        expect(closed!.meta).toEqual({ checked: false, closed: true });
        expect(done!.meta).toEqual({ checked: true });
        expect(itemText(closed!)).toBe('Dropped');
    });

    it('round-trips `[-]` unchanged', () => {
        const md = '- [ ] Open\n- [-] Dropped\n- [x] Done\n';
        expect(roundTrip(md)).toBe(md);
    });

    it('keeps nested and numbered closed items', () => {
        const md = '1. [-] Parent\n   - [-] Child\n   - [x] Other child\n2. [ ] Next\n';
        expect(roundTrip(md)).toBe(md);
    });

    it('starts a task list from a `[-]` item', () => {
        const states = parseMarkdown('- [-] Only one\n');
        expect(states[0]!.name).toBe('task-list');
    });

    it('leaves `[-]` without a following space as plain text', () => {
        const states = parseMarkdown('- [-]text\n');
        const list = states[0] as IBulletListState;
        expect(list.name).toBe('bullet-list');
    });

    it('writes `[-]` for a closed item even if it is also checked', () => {
        const states = parseMarkdown('- [x] Done\n');
        const item = (states[0] as ITaskListState).children[0]!;
        item.meta.closed = true;
        expect(new ExportMarkdown({ listIndentation: 1 }).generate(states)).toBe('- [-] Done\n');
    });
});
