import { COLOR_DEFAULT, COLOR_INHERIT, type ColorRef, resolveColor } from "@/core/colors";
import { getTheme, PALETTE_SLOT_NAMES, THEMES } from "@/core/themes";
import { useEditor, useStore } from "@/ui/hooks";
import { Panel } from "@/ui/panels/Panel";

export function ColorPanel(): React.ReactElement {
  const { plate, brush, apply } = useEditor();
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
    <Panel title="Colors">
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

      <fieldset style={{ marginTop: 6 }}>
        <legend>Apply</legend>
        <div className="row">
          <label title="Write the character">
            <input
              type="checkbox"
              checked={apply.char}
              onChange={(event) => {
                store.setApply({ char: event.target.checked });
              }}
            />
            Character
          </label>
          <label title="Write the foreground">
            <input
              type="checkbox"
              checked={apply.fg}
              onChange={(event) => {
                store.setApply({ fg: event.target.checked });
              }}
            />
            Fg
          </label>
          <label title="Write the background">
            <input
              type="checkbox"
              checked={apply.bg}
              onChange={(event) => {
                store.setApply({ bg: event.target.checked });
              }}
            />
            Bg
          </label>
        </div>
      </fieldset>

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
        <select
          className="grow"
          aria-label="Canvas default foreground"
          title="Canvas default foreground"
          value={plate.defaultFg}
          onChange={(event) => {
            store.setDefaultColor("fg", Number(event.target.value));
          }}
        >
          <option value={COLOR_DEFAULT}>Fg: default</option>
          {PALETTE_SLOT_NAMES.map((name, index) => (
            <option key={name} value={index}>
              {name}
            </option>
          ))}
        </select>
        <select
          className="grow"
          aria-label="Canvas default background"
          title="Canvas default background"
          value={plate.defaultBg}
          onChange={(event) => {
            store.setDefaultColor("bg", Number(event.target.value));
          }}
        >
          <option value={COLOR_DEFAULT}>Bg: default</option>
          {PALETTE_SLOT_NAMES.map((name, index) => (
            <option key={name} value={index}>
              {name}
            </option>
          ))}
        </select>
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
