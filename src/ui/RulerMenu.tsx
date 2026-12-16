import { useEditor, useStore } from "@/ui/hooks";
import { PopupMenu } from "@/ui/PopupMenu";

interface RulerMenuProps {
  /** The mark or span right-clicked, by its place in the plate's list, or null for the bare ruler. */
  index: number | null;
  /** Where it was asked for, in viewport pixels. */
  at: { x: number; y: number };
  onClose: () => void;
}

/**
 * A ruler's menu, from a right-click on it: delete the mark or span under
 * the pointer, show or hide them all, or clear them all. There is no
 * clearing one ruler alone: Photoshop has only Clear Guides, and a second
 * command a word apart from the first read as the same one.
 *
 * The one place Clear Ruler Marks is: the marks are made on the rulers,
 * and the View menu has their switch alone, as the tool column has the
 * others'. Show and Hide are here too, so a ruler that has lost its marks
 * says where they went.
 */
export function RulerMenu({ index, at, onClose }: RulerMenuProps): React.ReactElement {
  const { plate, prefs } = useEditor();
  const store = useStore();

  const mark = index === null ? undefined : plate.rulerMarks[index];
  const items = [
    ...(mark && index !== null
      ? [
          {
            label: mark.kind === "mark" ? "Delete Mark" : "Delete Span",
            onSelect: () => store.deleteRulerMark(index),
          },
          "separator" as const,
        ]
      : []),
    {
      label: prefs.showRulerMarks ? "Hide Ruler Marks" : "Show Ruler Marks",
      onSelect: () => store.toggleRulerMarks(),
    },
    // Hiding only changes the view; clearing deletes from the plate.
    "separator" as const,
    {
      label: "Clear Ruler Marks",
      disabled: plate.rulerMarks.length === 0,
      onSelect: () => store.clearRulerMarks(),
    },
  ];

  return <PopupMenu label="Ruler menu" items={items} at={at} onClose={onClose} />;
}
