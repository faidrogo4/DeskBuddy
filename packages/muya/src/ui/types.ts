import type { OffsetOptions, Placement } from '@floating-ui/dom';

export interface IBaseOptions {
    placement: Placement;
    offsetOptions: OffsetOptions;
    showArrow: boolean;
    /**
     * Keep the whole float inside the window: shift it along the reference
     * edge, and over the reference as a last resort, instead of letting part
     * of it hang off-screen. Off by default so existing floats keep their
     * placement; `flip()` alone only swaps sides and never moves a float that
     * overflows sideways.
     */
    keepInViewport?: boolean;
}
