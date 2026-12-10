# UI rules

Rules every screen of the prototype follows, with the reason for each. Tauminus copies the
behaviour, not the code.

## Structure

- Chrome icons come from Phosphor through the adapter `src/tau/icons.tsx`, which re-exports
  lucide-style names. Nothing in `src/tau` imports an icon package directly. Why: one mapping
  point keeps the set consistent.
- Vendor marks (agents, operating systems, forges) come only from `BrandMark`, `AgentIcon` and the
  registry in `src/tau/brand.ts`. A colour mark loads as an image; a one-colour mark paints through
  a CSS mask so it follows the theme. Why: one source for every surface.
- Design tokens (type, spacing, radius, control height, elevation, theme colours, terminal and
  syntax palettes) live in `src/tau/tokens.css` and the token blocks of `tau.css`.
- The theme resolves in the store and applies as `html[data-theme]`. Shortcut labels come from
  `shortcutLabel` and `matchShortcut`. Why: labels and real keys always agree.
- Prototype-only controls live in the review strip, never in product chrome.
- Every modal uses `Dialog` (`src/tau/dialog.tsx`); every dropdown uses `Select`
  (`src/tau/select.tsx`), never the OS menu. Menus stay anchored to their trigger.
- Pure logic lives in tested modules: `agents.ts` (status, groups, cancel), `commands.ts`
  (palette), `discovery.ts`, `addhost-logic.ts`, `hosttools-logic.ts` (SFTP, queue, tunnels,
  sharing), `files-logic.ts` (tree, editor guard, diff, changes groups), `projects-logic.ts`
  (paths, folders, reorder), `tabs-logic.ts` (pinned strip order, bulk closes, selection after a
  close, file and diff tabs, copy references, splits and moves, pane layouts, names, launch configs), `settings-logic.ts`, `highlight.ts`, `suggest.ts`.

## Desktop

- The sidebar is the full tree or the icon rail, never hidden. Hosts form one flat list with This
  computer first; projects and tabs indent under faint guides. Arrows show on hover and keyboard
  focus. Host status sits at the right, then `+` and `…` on hover.
- Hosts and projects reorder by drag or Alt+Up and Alt+Down; This computer stays first.
- Rows open their actions on right-click, Shift+F10 and the Menu key, matching their `…` button.
- Terminal panes have no header; pane actions live in the tab menu. A split tab is one rounded
  container; panes inside are square and joined by 1px hairlines.
- The layout button at the right of the tab strip opens the pane layout menu: Single (maximize the
  focused pane, the others keep running), Side by Side, Stacked, Grid and Main and Side, each with a
  small drawing; layouts that need more panes stay visible, disabled, with the reason. Split Right,
  Split Down and Equalize Sizes follow. Why: the arrangement is one click away and named in words.
- In a tab with two or more panes, hovering or focusing a pane shows Maximize and Close in its top
  right corner (always shown on touch screens). They sit over the terminal padding and do the same
  as the tab menu's Maximize Pane and Close Pane.
- A shared pane is the one exception: a 26px share bar on top and a 1px inset outline in
  `--tm-share`. Its tab and tree row carry one live mark, never share text. Viewers' scope ("From
  now on" or "Whole session") is chosen before the link exists. Sharing writes nothing into the
  terminal output.
- The tab strip scrolls inside itself; the work area never scrolls sideways.
- Buttons: primary is solid blue, secondary a neutral outline, danger a red outline, disabled
  grey. One height per row. Focus never paints the accent: fields darken their border, keyboard
  focus gets a neutral outline. Switches and checkboxes are blue on, grey off.
- Opened files are tabs in the project's strip, next to terminals. Opening a path focuses its tab
  if one exists: one file tab and one diff tab per path. A single click in the tree opens a preview
  tab in italics that the next single click reuses; a double click, Enter, an edit or Pin keeps it.
  Why: open files stay visible and one click away, and browsing the tree does not flood the strip.
- A file tab shows the tree's file icon, the file name and the full path as its tooltip. Two names
  that collide get a muted folder suffix. Unsaved edits show a dot that turns into the close
  button on hover; closing asks Save, Don't save or Cancel, and bulk closes leave those tabs open.
- The editor in a tab has no Back or Close and Escape does not close it. Its header keeps the
  breadcrumbs (host, project, path), the save state, Reveal in tree, View diff and Save. Closing
  any tab selects its left neighbour, else its right one.
- The Files tree tints rows of files open in tabs and marks the selected tab's file more strongly;
  Locate opened file reveals the selected tab's file.
- The editor auto saves after a pause except on production hosts and read-only files, and shows
  Saved, Saving, Unsaved or Not saved.

## Phone

- Four tabs from `MOBILE_NAV`: Terminal, Agents, Hosts, More. More lists `MORE_ITEMS`. The Agents
  badge is the Needs input count.
- Each screen draws its own header: a large title on main tabs that collapses into a 52px bar on
  scroll, a back button on sub-screens, a compact tab header on Terminal.
- A three-step neutral ladder (page, group, pressed), one radius per role (12 tappable, 16 group,
  24 sheet), inset grouped lists with a fixed icon column, colour only for state.
- Rows swipe and long-press; every gesture also has a visible way in.
- Files opens a file as a kept tab and switches to Terminal, which shows it full screen; the tab
  header opens the project's tab list, as for every other tab.
- When an agent asks, the key row turns into its answers. Ctrl latches once, then locks.

## Copy

- No " · " connectors in product copy; `src/test/tau-copy.test.ts` fails on any. Names keep their
  case, plurals are correct, terminal output matches what the real CLI prints.
- Agent output stays the CLI's own text; Tauminus never redraws it.
- Launch never shows Start; a partial restore shows a banner. App shortcuts use Ctrl+Shift or ⌘ so
  Ctrl+letter stays with the terminal.
