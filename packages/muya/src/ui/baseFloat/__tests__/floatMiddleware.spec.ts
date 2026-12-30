import { describe, expect, it } from 'vitest';
import { floatMiddleware } from '../index';

// Floats opt in to `keepInViewport` to stay fully on screen (the paragraph
// front menu used to hang off the left window edge in DeskBuddy's split view).
// Everything else keeps the original offset + flip placement.

const offsetOptions = { mainAxis: 0, crossAxis: 0, alignmentAxis: 0 };

describe('floatMiddleware', () => {
    it('keeps the original offset + flip pair by default', () => {
        expect(floatMiddleware({ offsetOptions }).map(m => m.name)).toEqual(['offset', 'flip']);
    });

    it('adds shift after flip when keepInViewport is set', () => {
        expect(
            floatMiddleware({ offsetOptions, keepInViewport: true }).map(m => m.name),
        ).toEqual(['offset', 'flip', 'shift']);
    });
});
