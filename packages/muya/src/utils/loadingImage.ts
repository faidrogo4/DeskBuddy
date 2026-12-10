import type Format from '../block/base/format';
import type { Nullable } from '../types';
import type { IImageInfo } from './image';
import { findContentDOM } from '../selection/dom';
import { getBlock, query } from './dom';
import { getImageInfo } from './image';

export interface ILoadingImage {
    block: Format;
    imageInfo: IImageInfo;
}

/**
 * Find the rendered `loading-<id>` placeholder image that stands in for an
 * image while `imageAction` persists it.
 *
 * Look the placeholder up again once the action settles instead of keeping
 * the block it was inserted into: replacing the document in the meantime (an
 * embedder's source-code round trip ends in `replaceContent`) rebuilds the
 * block tree, and an edit to the old block never reaches the live document.
 */
export function findLoadingImage(
    root: Nullable<HTMLElement>,
    loadingId: string,
): ILoadingImage | null {
    if (!root)
        return null;

    const wrapper = query<HTMLElement>(`span[data-id="${loadingId}"]`, root);
    if (!wrapper)
        return null;

    const block = getBlock(findContentDOM(wrapper));
    if (!block?.isContent())
        return null;

    // Inline images only render inside format blocks.
    return { block: block as Format, imageInfo: getImageInfo(wrapper) };
}
