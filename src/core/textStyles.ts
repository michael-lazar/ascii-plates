/**
 * Text styles: typed text rewritten in other Unicode letterforms.
 *
 * Most of these swap one character for one -- 𝔉𝔯𝔞𝔨𝔱𝔲𝔯, Ⓒⓘⓡⓒⓛⓔⓓ, ʇxǝʇ --
 * using the alphabets Unicode keeps for mathematics, the enclosed letters,
 * combining marks and letters borrowed from other scripts. The rest come
 * after them and add characters of their own: a bracket round each
 * letter, a character between letters, an ornament round the whole line.
 *
 * Which styles, their names and their order were chosen on a review page
 * that surveyed the web converters and libraries these come from (see
 * done.md). The order is familiar first, and with no headings in the
 * window it is all the structure the list has.
 *
 * Two rules hold for every style. A style with one case styles the other
 * case with it, as every converter does, so `hello` comes out squared
 * too. A style's digits are only ever its own: bold script has no digits
 * of its own, so it leaves them plain rather than borrowing bold's.
 */

import { toGraphemes } from "@/core/unicode";

export interface TextStyle {
  id: string;
  /** What the list shows while there is nothing typed. */
  name: string;
  /** The text restyled. Line breaks are kept. */
  apply: (text: string) => string;
}

const A = 0x41;
const LOWER_A = 0x61;
const ZERO = 0x30;

const isUpper = (ch: string) => ch >= "A" && ch <= "Z";
const isLower = (ch: string) => ch >= "a" && ch <= "z";
const isDigit = (ch: string) => ch >= "0" && ch <= "9";
const cp = (n: number) => String.fromCodePoint(n);

type Swap = (ch: string) => string;

/**
 * An alphabet laid out in runs of code points, as Unicode lays out most of
 * them: the first capital, the first small letter and the first digit,
 * any of which may be missing, and the letters that sit elsewhere.
 */
function runs(
  upper: number,
  lower: number,
  digit: number,
  holes: Record<string, string> = {},
): Swap {
  return (ch) => {
    const hole = holes[ch];
    if (hole) return hole;
    if (isUpper(ch) || isLower(ch)) {
      const index = ch.toUpperCase().charCodeAt(0) - A;
      const start = (isUpper(ch) ? upper || lower : lower || upper) || 0;
      return start ? cp(start + index) : ch;
    }
    if (isDigit(ch) && digit) return cp(digit + ch.charCodeAt(0) - ZERO);
    return ch;
  };
}

/** An alphabet given letter by letter, a to z, with either case standing in for a missing one. */
function table(
  lower: string | null,
  upper: string | null = null,
  digits: string | null = null,
): Swap {
  const lo = lower ? Array.from(lower) : null;
  const up = upper ? Array.from(upper) : null;
  const di = digits ? Array.from(digits) : null;
  return (ch) => {
    if (isLower(ch)) return (lo ?? up)?.[ch.charCodeAt(0) - LOWER_A] ?? ch;
    if (isUpper(ch)) return (up ?? lo)?.[ch.charCodeAt(0) - A] ?? ch;
    if (isDigit(ch) && di) return di[ch.charCodeAt(0) - ZERO] ?? ch;
    return ch;
  };
}

/** Small letters only, capitals left as they are: small caps' own look. */
function lowerOnly(lower: string): Swap {
  const lo = Array.from(lower);
  return (ch) => (isLower(ch) ? lo[ch.charCodeAt(0) - LOWER_A]! : ch);
}

/** A combining mark after every character but a space. */
const mark =
  (m: string): Swap =>
  (ch) =>
    ch === " " ? ch : ch + m;

/** Each character of each line swapped. */
const each =
  (swap: Swap) =>
  (text: string): string =>
    Array.from(text, (ch) => (ch === "\n" ? ch : swap(ch))).join("");

/** Each line reversed, then swapped: a turned line reads from its other end. */
const backwards =
  (swap: Swap) =>
  (text: string): string =>
    text
      .split("\n")
      .map((line) => Array.from(line).reverse().map(swap).join(""))
      .join("\n");

/** Per line, so an ornament or a joiner never runs across a line break. */
const perLine =
  (fn: (line: string) => string) =>
  (text: string): string =>
    text.split("\n").map(fn).join("\n");

const FLIP_OTHER: Record<string, string> = {
  ".": "˙",
  ",": "'",
  "'": ",",
  "?": "¿",
  "!": "¡",
  "(": ")",
  ")": "(",
  "[": "]",
  "]": "[",
  "{": "}",
  "}": "{",
  "<": ">",
  ">": "<",
  _: "‾",
  "&": "⅋",
  "6": "9",
  "9": "6",
};
const flipLetter = table("ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz", "∀ᗺƆᗡƎℲ⅁HIſꓘ˥WNOԀΌᴚS⊥∩ΛMX⅄Z");

const fullwidth: Swap = (ch) => {
  const code = ch.charCodeAt(0);
  if (ch === " ") return "　";
  return code >= 0x21 && code <= 0x7e ? cp(code + 0xfee0) : ch;
};

const styles: TextStyle[] = [];
const style = (id: string, name: string, apply: (text: string) => string) => {
  styles.push({ id, name, apply });
};

// --- Unicode's mathematical alphabets
style("bold", "Bold", each(runs(0x1d400, 0x1d41a, 0x1d7ce)));
style("italic", "Italic", each(runs(0x1d434, 0x1d44e, 0, { h: "ℎ" })));
style("bold-italic", "Bold italic", each(runs(0x1d468, 0x1d482, 0)));
style("sans", "Sans", each(runs(0x1d5a0, 0x1d5ba, 0x1d7e2)));
style("sans-bold", "Sans bold", each(runs(0x1d5d4, 0x1d5ee, 0x1d7ec)));
style("sans-italic", "Sans italic", each(runs(0x1d608, 0x1d622, 0)));
style("sans-bold-italic", "Sans bold italic", each(runs(0x1d63c, 0x1d656, 0)));
style(
  "script",
  "Script",
  each(
    runs(0x1d49c, 0x1d4b6, 0, {
      B: "ℬ",
      E: "ℰ",
      F: "ℱ",
      H: "ℋ",
      I: "ℐ",
      L: "ℒ",
      M: "ℳ",
      R: "ℛ",
      e: "ℯ",
      g: "ℊ",
      o: "ℴ",
    }),
  ),
);
style("bold-script", "Bold script", each(runs(0x1d4d0, 0x1d4ea, 0)));
style(
  "fraktur",
  "Fraktur",
  each(runs(0x1d504, 0x1d51e, 0, { C: "ℭ", H: "ℌ", I: "ℑ", R: "ℜ", Z: "ℨ" })),
);
style("bold-fraktur", "Bold fraktur", each(runs(0x1d56c, 0x1d586, 0)));
style(
  "double-struck",
  "Double-struck",
  each(runs(0x1d538, 0x1d552, 0x1d7d8, { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" })),
);
style("monospace", "Monospace", each(runs(0x1d670, 0x1d68a, 0x1d7f6)));

// --- Enclosed
style("circled", "Circled", each(runs(0x24b6, 0x24d0, 0x245f, { "0": "⓪" })));
style("circled-filled", "Circled filled", each(runs(0x1f150, 0, 0)));
style("squared", "Squared", each(runs(0x1f130, 0, 0)));
style("squared-filled", "Squared filled", each(runs(0x1f170, 0, 0)));
// No parenthesized zero: Unicode has none.
style("parenthesized", "Parenthesized", each(runs(0x1f110, 0x249c, 0x2473, { "0": "0" })));

// --- Width and size
style("fullwidth", "Fullwidth", each(fullwidth));
style("small-caps", "Small caps", each(lowerOnly("ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ")));
style(
  "superscript",
  "Superscript",
  each(table("ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖᑫʳˢᵗᵘᵛʷˣʸᶻ", "ᴬᴮᶜᴰᴱᶠᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾQᴿˢᵀᵁⱽᵂˣʸᶻ", "⁰¹²³⁴⁵⁶⁷⁸⁹")),
);
style("subscript", "Subscript", each(table("ₐbcdₑfgₕᵢⱼₖₗₘₙₒₚqᵣₛₜᵤᵥwₓyz", null, "₀₁₂₃₄₅₆₇₈₉")));

// --- Turned
style(
  "upside-down",
  "Upside down",
  backwards((ch) => FLIP_OTHER[ch] ?? flipLetter(ch)),
);
style(
  "mirrored",
  "Mirrored",
  backwards(table("ɒdɔbǝʇϱʜiįʞlmnoqpɿƨɈυvwxγz", "AꓭƆꓷƎŦӘHIႱꓘ⅃MИOᑫϘЯƧTUVWXYZ")),
);

// --- Combining marks, which share the cell with the character they mark
style("strikethrough", "Strikethrough", each(mark("̶")));
style("tilde-strikethrough", "Tilde strikethrough", each(mark("̴")));
style("slash", "Slash", each(mark("̸")));
style("underline", "Underline", each(mark("̲")));
style("double-underline", "Double underline", each(mark("̳")));

// --- Look-alikes
style(
  "stroked",
  "Stroked",
  each(table("Ⱥƀȼđɇfǥħɨɉꝁłmnøᵽꝗɍsŧᵾvwxɏƶ", "ȺɃȻĐɆFǤĦƗɈꝀŁMNØⱣꝖɌSŦᵾVWXɎƵ")),
);
style("currency", "Currency", each(table(null, "₳฿₵ĐɆ₣₲ⱧłJ₭Ⱡ₥₦Ø₱QⱤ₴₮ɄV₩ӾɎⱫ")));
style("angles", "Angles", each(table(null, "ΛBᄃDΣFGΉIJKᄂMПӨPQЯƧƬЦVЩXYZ")));
style("wizard", "Wizard", each(table("ǟɮƈɖɛʄɢɦɨʝӄʟʍռօքզʀֆȶʊʋաӼʏʐ")));
style("faux-thai", "Faux Thai", each(table("ค๒ς๔єŦﻮђเןкl๓ภ๏קợгรtยשฬץאz")));
style(
  "cherokee",
  "Cherokee",
  each(table("ꭺᏼꮯꭰꭼꮁᏽꮋꮖꭻꮶꮮꮇꮑꮎꮲꭴꭱꮪꭲꮼꮩꮤꮂꭹꮓ", "ᎪᏴᏟᎠᎬᎱᏀᎻᏆᎫᏦᏞᎷᏁᎾᏢᎤᎡᏚᎢᏬᏙᎳᎲᎩᏃ")),
);
style("yi", "Yi", each(table(null, "ꍏꌃꉓꀸꍟꎇꁅꃅꀤꀭꀘ꒒ꂵꈤꂦꉣꆰꋪꌗ꓄ꀎꃴꅏꊼꌩꁴ")));
style("faux-cjk", "Faux CJK", each(table(null, "卂乃匚ᗪ乇千Ꮆ卄丨ﾌҜㄥ爪几ㄖ卩Ɋ尺丂ㄒㄩᐯ山乂ㄚ乙")));
style("faux-kana", "Faux kana", each(table(null, "ﾑ乃ᄃり乇ｷムんﾉﾌズﾚﾶ刀のｱゐ尺丂ｲひ√Wﾒﾘ乙")));

// --- A bracket round every character but a space
for (const [id, name, open, close] of [
  ["bag", "Bag brackets", "⟅", "⟆"],
  ["boxed", "Boxed", "[\u0332\u0305", "\u0332\u0305]"],
  ["square", "Square brackets", "[", "]"],
  ["corner", "Corner brackets", "「", "」"],
  ["white-corner", "White corners", "『", "』"],
  ["tacks", "Tacks", "⊣", "⊢"],
  ["quill", "Quill brackets", "⁅", "⁆"],
  ["curly", "Curly brackets", "❴", "❵"],
  ["wiggly", "Wiggly fences", "⧘", "⧙"],
  ["tortoise", "Tortoise shells", "〔", "〕"],
  ["white-tortoise", "White tortoise shells", "〘", "〙"],
  ["white-lenticular", "White lenticular", "〖", "〗"],
  ["lenticular", "Lenticular", "【", "】"],
  ["double-parentheses", "Double parentheses", "⸨", "⸩"],
  ["light-tortoise", "Light tortoise shells", "❲", "❳"],
  ["image", "Image brackets", "⦇", "⦈"],
  ["flat-parentheses", "Flat parentheses", "❪", "❫"],
  ["half-circles", "Half circles", "◖", "◗"],
  ["dotted-angles", "Dotted angles", "⦑", "⦒"],
  ["binding", "Binding brackets", "⦉", "⦊"],
  ["heavy-angles", "Heavy angles", "❰", "❱"],
  ["heavy-chevrons", "Heavy chevrons", "❮", "❯"],
  ["angle", "Angle brackets", "〈", "〉"],
  ["light-angles", "Light angles", "❬", "❭"],
  ["double-angles", "Double angles", "《", "》"],
  ["precedes", "Precedes", "≺", "≻"],
  ["guillemets", "Guillemets", "‹", "›"],
  ["stroked-arrows", "Stroked arrows", "⇷", "⇸"],
  ["wave-arrows", "Wave arrows", "↜", "↝"],
  ["loop-arrows", "Loop arrows", "↫", "↬"],
  ["fish-tails", "Fish tails", "⥽", "⥼"],
] as const) {
  style(
    `bracket-${id}`,
    name,
    each((ch) => (ch === " " ? ch : open + ch + close)),
  );
}

// --- A character between every two, and at the ends for some
const joined = (joiner: string, ends: boolean) =>
  perLine((line) => {
    const inner = Array.from(line).join(joiner);
    return ends ? joiner + inner + joiner : inner;
  });
style("waves-between", "Waves between", joined("≋", true));
style("shade-between", "Shade between", joined("░", true));
style("sparkles-between", "Sparkles between", joined("✧", false));

// --- An ornament before and after the line
for (const [id, name, before, after] of [
  ["shade-ramp", "Shade ramp", "░▒▓█", "█▓▒░"],
  ["shooting-stars", "Shooting stars", "★彡", "彡★"],
] as const) {
  style(
    `ornament-${id}`,
    name,
    perLine((line) => `${before} ${line} ${after}`),
  );
}

export const TEXT_STYLES: readonly TextStyle[] = styles;

/** Wider than its cells by more than this, and a character covers part of the next. */
const SPILL = 1.1;

/** The share of a style's characters that must spill for the style to be spaced. */
const SPACED_SHARE = 0.9;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * Whether a style needs a blank cell after each character to keep its
 * characters from covering one another, given how wide each is drawn in
 * the document's font, in its own cells.
 *
 * Decided for the style, over the characters it draws for every letter
 * and digit, and never for what is typed: a row that changed shape as a
 * word was typed would be hard to read. Only a style whose characters are
 * nearly all too wide is spaced, which on a Mac in Menlo is the circled,
 * squared and parenthesized ones, every one of whose characters is about
 * one and two-thirds cells wide. A style with a few wide letters, as the
 * math alphabets' m and w are, is left as drawn: spaced for those, Bold
 * came out twice as wide for a letter that might not be in the text. The
 * nearest of those, Bold script, has two in three of its characters
 * spill, well short of the line.
 *
 * Measured, not listed, so a document in a font that draws these
 * characters at cell width, or with ambiguous characters two cells wide,
 * spaces nothing it does not need to.
 */
export function needsRoom(textStyle: TextStyle, cellsWide: (grapheme: string) => number): boolean {
  const drawn = Array.from(ALPHABET).flatMap((ch) => {
    const out = textStyle.apply(ch);
    return out === ch ? [] : toGraphemes(out);
  });
  if (drawn.length === 0) return false;
  const spilling = drawn.filter((g) => cellsWide(g) > SPILL).length;
  return spilling / drawn.length >= SPACED_SHARE;
}

/**
 * The text in a style, with a space between every two characters when
 * spaced: room for a character drawn wider than its cell to sit in
 * without covering the next.
 */
export function styleText(textStyle: TextStyle, text: string, spaced: boolean): string {
  const styled = textStyle.apply(text);
  if (!spaced) return styled;
  return styled
    .split("\n")
    .map((line) => toGraphemes(line).join(" "))
    .join("\n");
}
