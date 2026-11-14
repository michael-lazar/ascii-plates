/**
 * Transparent, as the chrome shows it: in a swatch, a chip, the status bar.
 *
 * Grey and white stripes rather than the canvas's checker. The canvas's
 * is two tones of the paper six percent apart, which is right over a
 * whole plate and all but invisible in a swatch eighteen pixels tall --
 * there it read as white. One pattern for every swatch-sized place, so
 * Transparent looks like the same thing wherever the chrome names it.
 */
export const TRANSPARENT_SWATCH = "repeating-linear-gradient(45deg, #fff 0 3px, #bbb 3px 6px)";
