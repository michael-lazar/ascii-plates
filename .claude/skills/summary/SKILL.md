---
name: summary
description: Summarize what was worked on in this repository over a time period, from the git history, as brief bullets grouped by feature and bugfix rather than by commit. Use when the user types /summary with a period such as "last night", "today", "this week", "since Friday" or "the last 3 days", or asks what they worked on or got done recently.
---

# Summary

Turn the commits in a time period into a short account of what changed in
the app: features added or reworked, bugs fixed, things tried and dropped.
The reader knows the app well; they want to remember what they did, not
re-read the log.

## 1. Work out the period

The argument is a plain-English period. Today's date is in the context. Work
sessions run late, so a day ends at **04:00 the next morning**, not at
midnight: a commit at 01:30 on Tuesday belongs to Monday.

| Argument | `--since` | `--until` |
| --- | --- | --- |
| last night | yesterday 17:00 | today 04:00 |
| tonight, this evening | today 17:00 | now |
| today | today 04:00 | now |
| yesterday | yesterday 04:00 | today 04:00 |
| this morning | today 04:00 | today 12:00 |
| this week | Monday 04:00 | now |
| last week | the Monday before 04:00 | Monday 04:00 |
| this weekend, the weekend | Saturday 04:00 | Monday 04:00 |
| since <day/date> | that day 04:00 | now |
| last N days | N days ago 04:00 | now |
| (none) | the last session, see below | |

With no argument, summarize the most recent session: walk back from the
newest commit and stop at the first gap of 6 hours or more.

If "last night" finds nothing, the person may mean their latest session that
ran into the night: say so and summarize the most recent evening that has
commits, naming its date.

State the period you used in one line at the top, as dates and times, so a
wrong reading is easy to spot.

## 2. Read the commits

```sh
git log --since='<since>' --until='<until>' --reverse \
  --format='%h %ad %s%n%b' --date=format:'%a %d %b %H:%M' --stat
```

Only the person's own commits count when the repository has other authors
(`--author` with the git user's name). Look at all branches (`--all`) only if
asked.

Subjects in this repository are written in plain English and are usually
enough. Read the diff (`git show <hash>`) when a subject is vague, when
several commits touch the same thing and the end state is unclear, or to
tell a fix from a feature.

## 3. Group by outcome, not by commit

- **Net effect only.** A commit and its revert cancel out. A change made,
  reworked and settled is one bullet describing where it settled. Do not
  list intermediate steps.
- **Tried and dropped** is worth one bullet when something was built and then
  reverted, because it records a decision ("Tried a ring on the Stamp's
  crosshair; reverted").
- **Group by feature or area**: a tool, a panel, a dialog, the file format,
  export. Several commits on the Stamp tool become one or two bullets about
  the Stamp.
- **Fixes** are bullets that say what was wrong from the user's side, not
  which function changed.
- **Housekeeping** (formatting, lint, test-only, dependency lists, refactors
  with no visible change) folds into one short bullet at the end, or is left
  out if trivial.
- **Planning and notes**: commits that only touch `CLAUDE.md` issues,
  `docs/design/`, `docs/done.md` or the roadmap are design work, not shipped
  changes. Put them under their own heading, briefly (issues added, parked,
  decisions recorded). Docs updated alongside a feature are part of that
  feature and need no mention.

## 4. Write it

```
**Mon 21 Dec, 17:00 – Tue 22 Dec, 04:00** · 17 commits

**Features**
- Stamp: cells set down show where they were lifted from
- Canvas pointers are now drawn by the app, with + and − badges and a
  pipette while a modifier is held

**Fixes**
- Right button no longer does anything with tools that don't draw

**Tried and dropped**
- Naming the Stamp's Clear button Cancel while cut cells are held

**Planning**
- Parked pixel modes for the painting tools
- Recorded the modifier-pointer design (badge size, placement)
```

- Headings appear only when they have bullets. Order: Features, Fixes,
  Tried and dropped, Planning, Housekeeping.
- Bullets are brief: one line where possible, two at most. Lead with the
  thing (tool, panel, menu item), then what changed. Use the app's own names
  for things, as the commits and the user guide do.
- No commit hashes, no per-commit lists, no counts per bullet.
- Do not offer CHANGELOG entries or write to any file. This is a reply in
  the conversation only.
- If the period has no commits, say so and name the nearest earlier day
  that has some.
