import { useLayoutEffect, useRef, useState } from "react";
import { GLYPH_SEAT_AS_IS, type GlyphSeat, measureGlyph, seatGlyph } from "@/render/metrics";

/**
 * Seat a character in the box its span is in, with a clear margin above
 * and below it, and no wider than the box.
 *
 * Measured against the element's own computed font rather than against
 * the stylesheet written out a second time here, and remeasured only
 * when the character or `restyle` changes. The span is set at
 * `line-height: 1`, so its line box is the font size.
 */
export function useGlyphSeat(
  char: string,
  margin: number,
  restyle?: unknown,
): {
  ref: React.RefObject<HTMLSpanElement | null>;
  seat: GlyphSeat;
} {
  const ref = useRef<HTMLSpanElement>(null);
  const [seat, setSeat] = useState<GlyphSeat>(GLYPH_SEAT_AS_IS);

  // `restyle` is never read here: a style reaches the element through
  // CSS, and the effect reads the result back off the element's computed
  // font. It is a dependency so that a change of style is remeasured.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      setSeat(GLYPH_SEAT_AS_IS);
      return;
    }
    const style = getComputedStyle(element);
    const size = Number.parseFloat(style.fontSize);
    const face = `${style.fontStyle} ${style.fontWeight} `;
    const glyph = measureGlyph(char, size, style.fontFamily, face);
    const box = element.parentElement;
    const height = box?.clientHeight ?? 0;
    const width = box?.clientWidth ?? 0;
    setSeat(
      glyph && height > 0 && width > 0
        ? seatGlyph(glyph, size, height, margin, width)
        : GLYPH_SEAT_AS_IS,
    );
  }, [char, margin, restyle]);

  return { ref, seat };
}

/** The transform a seat asks for, or none where it asks for nothing. */
export function seatStyle(seat: GlyphSeat): React.CSSProperties | undefined {
  if (seat.scale === 1 && seat.shift === 0) return undefined;
  return { transform: `translateY(${seat.shift}px) scale(${seat.scale})` };
}
