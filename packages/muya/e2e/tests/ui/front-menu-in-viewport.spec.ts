import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures/muya';
import { editor, floats } from '../helpers/selectors';

/**
 * The paragraph front menu must always show in full inside the window.
 *
 * The menu (230px wide) is centred under the paragraph handle, which sits
 * ~40px from the editor's left edge. When the editor is narrow and starts at
 * the window's left edge (DeskBuddy's split view), half of the menu used to
 * hang off-screen; on a short window it could also run off the bottom,
 * because `flip()` only swaps sides and never slides the float back in.
 */

async function openFrontMenu(page: Page): Promise<void> {
    const para = page.locator(editor.paragraph).first();
    const box = await para.boundingBox();
    if (!box)
        throw new Error('paragraph has no bounding box');

    await page.mouse.move(box.x + 10, box.y + box.height / 2);
    await page.waitForTimeout(50);
    await page.mouse.move(box.x + 12, box.y + box.height / 2);

    const wrapper = page.locator(floats.paragraphFrontButton);
    await expect.poll(async () => wrapper.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0
            && r.height > 0
            && Number.parseFloat((el as HTMLElement).style.opacity || '0') > 0;
    }), { timeout: 3_000 }).toBe(true);

    await page.locator(floats.paragraphFrontButtonInner).click();
    await expect(
        page.locator(`${floats.paragraphFrontMenu} .turn-into-item`).first(),
    ).toBeVisible({ timeout: 3_000 });
}

// The `.mu-float-wrapper` box that holds the menu, once shown and sized.
async function menuBox(page: Page) {
    return page.locator(floats.paragraphFrontMenu).evaluate((el) => {
        const wrapper = el.parentElement!;
        const r = wrapper.getBoundingClientRect();
        return {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
            opacity: Number.parseFloat(wrapper.style.opacity || '0'),
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
        };
    });
}

async function expectMenuInsideWindow(page: Page): Promise<void> {
    await expect.poll(async () => {
        const b = await menuBox(page);
        return b.opacity === 1
            && b.width > 100
            && b.height > 100
            && b.left >= 0
            && b.top >= 0
            && b.right <= b.innerWidth
            && b.bottom <= b.innerHeight;
    }, { timeout: 3_000 }).toBe(true);
}

test.describe('paragraph front menu stays inside the window', () => {
    test('a narrow editor at the left window edge does not cut the menu off on the left', async ({ page }) => {
        // 700px wide: the editor column starts at the window edge, as the left
        // pane of a split view does, so the handle is well within half a menu
        // width of x = 0.
        await page.setViewportSize({ width: 700, height: 800 });
        await page.evaluate(() => window.muya!.setContent('hello world'));
        await openFrontMenu(page);

        const handle = await page.locator(floats.paragraphFrontButton).boundingBox();
        const { width } = await menuBox(page);
        // Precondition: centred under the handle, the menu would overflow.
        expect(handle!.x + handle!.width / 2).toBeLessThan(width / 2);

        await expectMenuInsideWindow(page);
    });

    test('a short window does not cut the menu off at the bottom', async ({ page }) => {
        // Too short for the menu to fit either below or above the first
        // paragraph, so it has to slide up over the line instead.
        await page.setViewportSize({ width: 700, height: 300 });
        await page.evaluate(() => window.muya!.setContent('hello world'));
        await openFrontMenu(page);

        await expectMenuInsideWindow(page);
    });
});
