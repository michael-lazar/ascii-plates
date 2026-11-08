import { COLOR_DEFAULT, COLOR_INHERIT, type ColorRef, resolveColor } from "@/core/colors";
import { getTheme, PALETTE_SLOT_NAMES, THEMES } from "@/core/themes";
import { ColorChooser } from "@/ui/ColorChooser";
import { useEditor, useStore } from "@/ui/hooks";
import { Panel } from "@/ui/panels/Panel";

export function ColorPanel(): React.ReactElement {
  const { plate, brush } = useEditor();
  const store = useStore();
  const theme = getTheme(plate.themeId);

  const swatches = (role: "fg" | "bg", active: ColorRef) => (
    <div className="palette">
      {PALETTE_SLOT_NAMES.map((slotName, index) => (
        <button
          key={slotName}
          type="button"
          className="swatch"
          aria-pressed={active === index}
          aria-label={`${role === "fg" ? "Foreground" : "Background"} ${slotName}`}
          title={`${index}: ${slotName}`}
          style={{ background: theme.palette[index] }}
          onClick={() => {
            store.setBrushColor(role, index);
          }}
        />
      ))}
    </div>
  );

  return (
    <Panel id="colors" title="Colors">
      <div className="row">
        <div className="swatch-pair" title="Foreground over background">
          <span className="fg" style={{ background: resolveColor(brush.fg, theme, "fg") }} />
          <span
            className="bg"
            style={{
              background:
                brush.bg === COLOR_INHERIT ? "transparent" : resolveColor(brush.bg, theme, "bg"),
              backgroundImage:
                brush.bg === COLOR_INHERIT
                  ? "repeating-linear-gradient(45deg, #fff 0 3px, #bbb 3px 6px)"
                  : undefined,
            }}
          />
        </div>
        <div className="stack grow">
          <button
            type="button"
            onClick={() => {
              store.swapBrushColors();
            }}
          >
            Swap
          </button>
          <button
            type="button"
            onClick={() => {
              store.setBrushColor("fg", COLOR_DEFAULT);
              store.setBrushColor("bg", COLOR_INHERIT);
            }}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="row">
        <span className="row-label">Fg</span>
        <div className="grow">{swatches("fg", brush.fg)}</div>
      </div>
      <div className="row">
        <span className="row-label" />
        <button
          type="button"
          className="grow"
          aria-pressed={brush.fg === COLOR_DEFAULT}
          onClick={() => {
            store.setBrushColor("fg", COLOR_DEFAULT);
          }}
        >
          Default
        </button>
      </div>

      <div className="row">
        <span className="row-label">Bg</span>
        <div className="grow">{swatches("bg", brush.bg)}</div>
      </div>
      <div className="row">
        <span className="row-label" />
        <button
          type="button"
          className="grow"
          aria-pressed={brush.bg === COLOR_INHERIT}
          title="Let the layer below show through"
          onClick={() => {
            store.setBrushColor("bg", COLOR_INHERIT);
          }}
        >
          Transparent
        </button>
        <button
          type="button"
          className="grow"
          aria-pressed={brush.bg === COLOR_DEFAULT}
          onClick={() => {
            store.setBrushColor("bg", COLOR_DEFAULT);
          }}
        >
          Default
        </button>
      </div>

      {/*
       * Which channels a stroke writes used to be a fieldset here, under
       * the colours it switches. It is a property of the tool rather than
       * of the palette -- and not even the same three from one tool to the
       * next -- so it lives on the options bar now, as Writes.
       */}

      <div className="row" style={{ marginTop: 6 }}>
        <span className="row-label">Theme</span>
        <select
          className="grow"
          value={plate.themeId}
          onChange={(event) => {
            store.setTheme(event.target.value);
          }}
        >
          {THEMES.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </select>
      </div>

      <div className="row">
        <span className="row-label">Canvas</span>
        <ColorChooser
          label="Canvas default foreground"
          value={plate.defaultFg}
          theme={theme}
          channel="fg"
          onChange={(color) => {
            store.setDefaultColor("fg", color);
          }}
        />
        <ColorChooser
          label="Canvas default background"
          value={plate.defaultBg}
          theme={theme}
          channel="bg"
          // The second of the pair sits in the right half of the row, and
          // the menu is wider than the trigger it hangs from.
          align="right"
          onChange={(color) => {
            store.setDefaultColor("bg", color);
          }}
        />
      </div>

      <div className="row">
        <button
          type="button"
          className="grow"
          title="Swap the canvas default foreground and background"
          onClick={() => {
            store.invertDefaults();
          }}
        >
          Invert canvas
        </button>
      </div>
    </Panel>
  );
}
