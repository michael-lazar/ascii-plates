import icon2x from "@/ui/assets/app-icon@2x.png";
import icon from "@/ui/assets/app-icon.png";

/**
 * The application's icon, at the head of the tool column.
 *
 * Where a paint program keeps its mark: Photoshop's toolbox opened with
 * one for years. Without it the first tool sat hard in the window's
 * corner. The icon rather than the name, which the window's title bar
 * already gives and which would not fit the column in any case.
 *
 * Rendered from `scripts/icon.html` at its own size, like every other
 * copy of the icon, rather than scaled down from the big one: the plate's
 * border has to stay a crisp line at this size.
 */
export function AppBadge(): React.ReactElement {
  return (
    <div className="app-badge">
      <img src={icon} srcSet={`${icon} 1x, ${icon2x} 2x`} alt="Ascii Plates" title="Ascii Plates" />
    </div>
  );
}
