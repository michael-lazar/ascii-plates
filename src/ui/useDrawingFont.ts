/**
 * Which font drew a character shown in the chrome.
 *
 * Lifted out of the character picker when the Font Browser wanted the
 * same line under its own grid.
 */

import { useEffect, useState } from "react";
import { type Coverage, covers } from "@/render/coverage";
import type { FontSpec } from "@/render/metrics";
import { drawsCell } from "@/ui/CellGlyph";
import { canAskRenderedFonts, fontCoverage, renderedFonts } from "@/ui/fonts";

/**
 * What `family` has, read from its file: null while it is being read and
 * where it cannot be.
 */
export function useFontCoverage(family: string): Coverage | null {
  const [read, setRead] = useState<{ family: string; coverage: Coverage | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fontCoverage(family).then((coverage) => {
      if (!cancelled) setRead({ family, coverage });
    });
    return () => {
      cancelled = true;
    };
  }, [family]);
  return read?.family === family ? read.coverage : null;
}

/**
 * The font that drew `char`, or "" where that cannot be said.
 *
 * On the desktop Chromium is asked about the glyph `selector` finds,
 * which is set in the font being asked about, so a character the font
 * lacks names the fallback font that stepped in. Elsewhere the font is
 * named when its character map has the character, and nothing is said
 * when it does not.
 */
export function useDrawingFont(
  char: string,
  family: string,
  coverage: Coverage | null,
  selector: string,
): string {
  const [asked, setAsked] = useState<{ char: string; family: string; font: string } | null>(null);
  const canAsk = canAskRenderedFonts();

  useEffect(() => {
    if (!canAsk || char === "") return;
    let cancelled = false;
    // After the glyph has been laid out in the font it is being asked about.
    const frame = requestAnimationFrame(() => {
      void renderedFonts(selector).then(([font]) => {
        if (!cancelled) setAsked({ char, family, font: font ?? "" });
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [canAsk, char, family, selector]);

  if (char === "") return "";
  if (canAsk) return asked?.char === char && asked.family === family ? asked.font : "";
  return coverage && covers(coverage, char) ? family : "";
}

/** What is said to draw a block or shade the app draws itself. */
export const BUILT_IN_GLYPH = "Built-in glyph";

/**
 * What draws `char` on the plate: Built-in glyph for a block the app
 * draws itself, which no font is asked about, and otherwise the font, as
 * `useDrawingFont` finds it.
 */
export function useDrawnBy(
  char: string,
  font: FontSpec,
  coverage: Coverage | null,
  selector: string,
): string {
  const builtIn = drawsCell(char, font.blocks);
  const drawing = useDrawingFont(builtIn ? "" : char, font.family, coverage, selector);
  return builtIn ? BUILT_IN_GLYPH : drawing;
}

/**
 * `useDrawnBy` for several characters at once, for the hotkey bar's
 * twelve keys: the character at each index is asked about at the
 * selector `selectorOf` gives for it, one after another.
 */
export function useDrawnByEach(
  chars: readonly string[],
  font: FontSpec,
  coverage: Coverage | null,
  selectorOf: (index: number) => string,
): string[] {
  const key = chars.join("\u0000");
  const [asked, setAsked] = useState<{ key: string; family: string; fonts: string[] } | null>(null);
  const canAsk = canAskRenderedFonts();
  const family = font.family;
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked again when the characters change, by their key
  useEffect(() => {
    if (!canAsk) return;
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      void Promise.all(
        chars.map((char, index) =>
          char === "" || drawsCell(char, font.blocks)
            ? Promise.resolve("")
            : renderedFonts(selectorOf(index)).then(([found]) => found ?? ""),
        ),
      ).then((fonts) => {
        if (!cancelled) setAsked({ key, family, fonts });
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [canAsk, key, family, font.blocks]);

  return chars.map((char, index) => {
    if (char === "") return "";
    if (drawsCell(char, font.blocks)) return BUILT_IN_GLYPH;
    if (canAsk)
      return asked?.key === key && asked.family === family ? (asked.fonts[index] ?? "") : "";
    return coverage && covers(coverage, char) ? family : "";
  });
}
