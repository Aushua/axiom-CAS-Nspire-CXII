# Axiom changelog

<!--
  What's new reads this file from main (features/cas/screen/changelog.ts), so a
  release's notes are right as soon as it's tagged. The newest release goes first.

  - A release is one `## ` heading:  ## [v0.4.0](compare link) — 2026-12-01
    The version is linked to the changes since the release before it; the date
    after the dash is the day it shipped.
  - "Uncommitted" is the next release's notes: what changed, where it lives (menu
    path, key, file or app) and what it replaced, technical rather than
    promotional. A dev build's What's new opens on them; a release build never
    shows them, and a release rewrites them for the student.
  - The first image in a release, alone on its line, is the hero above its title.
    A relative path (assets/changelog/0.4.0.png) is read from the repo on main.
  - Everything else is ordinary GitHub markdown: headings, lists, tables, code,
    quotes, task lists, pictures.
  - An add-on is an ordinary markdown link to `#addon:<id>` — `[Lessons](#addon:lessons)`
    draws its name with a preview on hover, and either the name or the preview
    opens its listing in Add-ons.
  - Something live is one line of its own (features/cas/screen/changelog-embeds.tsx):
      :::keys Ctrl+Shift+↓      the keys as keycaps
      :::release v0.3.0         turns to that release's notes
      :::file src/main.tsx      a file in the repo on main, opened on GitHub
    Outside a list (an embed ends the list it interrupts). A `- [x] …` task line
    is drawn with beUI's checkbox and reads as a record, not a to-do.
-->

## Uncommitted

### Added

- **Graphs**: a curve can be dragged by hand — the point under the pointer moves, the
  function is rewritten to match, and the sliders follow (`graphs/model.ts`). **Analyze
  Graph** names the zeros, turning points and asymptotes of what is on screen
  (`graphs/analyze.ts`). `menu 3 1` also takes an inequality such as `y < x² + 1` and
  fills the region it holds.
- **A connected handheld** (`link/`): a TI-Nspire on a USB cable in Chrome or Edge,
  through WebUSB. **Handheld** in the header lists its folders and files, what it is and
  how full it is, and **Open** brings a document here with **Save** writing it back; the
  open document or files from the computer go the other way, and files and folders can be
  renamed, copied, made and deleted. The arrows work the list, Enter opens and Backspace
  goes up a folder, so it all works without a mouse. The link comes back after a reload
  and answers as soon as the cable is plugged in.
- **Add-ons** (`features/cas/addons/`): a store in the header (the puzzle), laid out as
  shelves — Discover, Installed, Liked, then each category — with search and a Featured
  row. An add-on's page shows its screenshots, what it does, and every permission it asks
  for in plain words. **Install** fills with the real download and the code is kept for
  offline use; **Remove** asks inside itself and can delete what the add-on kept. Each
  add-on is a chunk of its own, downloaded only once installed (`scripts/precache.mjs`),
  and the header's menu opens the installed ones. The store is hidden in Press-to-Test.
  The assistant is now one of them.
- **Packs** (`features/cas/addons/packs/`): a pack is a script from a GitHub repo, run in
  QuickJS in a worker. It adds commands after the last item of a menu, claims a key
  combination the handheld leaves free, and reads the calculator only through the
  permissions it declares. Nothing downloads until Packs is switched on in **Add-ons ▸
  Packs**.
- **[Lessons](#addon:lessons)** records the keys a page takes, tidies them into steps
  and shares them as a `#L=` link that plays back key by key, the menu picks spelled out
  in a caption.
- **[Teacher Kit](#addon:teacher)** writes a quiz once — choices, true/false, a short
  **answer** typed in its box or taken from the calculator, or **working** from any page —
  prints it or its key, and sends an **online quiz** as a full `#Q=` link. A student
  answers in a bar they can drag anywhere (at the bottom by default): maths answers are
  compared, prose and working are marked by the teacher, and a question can require
  working, sent as several lines from one page or the whole document. Pasting codes under
  **Collect** marks the automatic ones and shows an amber **to mark** badge for the rest,
  with every line there to read. A link can lock the calculator in Press-to-Test until the
  quiz is finished, and ending it keeps whatever was made during it.
- **[Practice](#addon:practice)** (`addons/practice/`): a panel of fresh questions on
  derivatives, antiderivatives, equations, expanding and fractions, marked by the engine
  by value, so `2(x+1)` passes where `2x+2` does. A hint comes before the answer (which
  doesn't count), and the streak, best streak and total are kept in this browser.
- **[Key Coach](#addon:keycoach)** (`addons/keycoach/`): names a command and you find it
  in the real Calculator menu — by menu, Ctrl+M, keypad or a click. Your path follows as
  you open submenus, red where it strays, and only the item you pick is marked, so backing
  out of a wrong submenu is free; while a card waits, that pick isn't run. Cards come back
  after a day, three days, a week, then three weeks, and one menu can be drilled on its
  own.
- **[Formula Sheets](#addon:formulas)** (`addons/formulas/`): six reference sheets —
  algebra, trigonometry, calculus, statistics, finance and measurement — drawn as the
  calculator draws them. **Insert** types a formula into the entry line, **Copy** copies
  it as text the calculator reads, and search finds one by name or by what's in it.
- **[Worksheet Export](#addon:worksheet)** (`addons/worksheet/`): a document as a clean
  handout, Calculator entries as numbered questions with their answers or blank lines.
  Print it or save it as a PDF, or download Markdown, LaTeX or a Jupyter notebook (Python
  pages as cells that run), choosing the pages and whether it's the worksheet or the key.
- **[Presenter](#addon:presenter)** (`addons/presenter/`): the calculator full screen with
  the keypad beside it, each key pressed as a keycap for a few seconds, a laser dot in
  place of the pointer, pages stepped from the header, and a connected handheld's own
  screen mirrored instead, its keys left on the calculator.
- **[Snapshot](#addon:snapshot)** (`addons/snapshot/`): the screen at its own size on a
  padded card, with the document's title and page number under it, in dark, light or
  paper, or without the caption; copy the PNG to the clipboard or download it.
- **[Read Aloud](#addon:read-aloud)** (`addons/read-aloud/`): reads the entry line, the
  history or a Notes page with the device's own voice, a sentence at a time, marking each
  as it speaks. Maths is turned into words first (`x^2=4` as "x squared equals 4"), the
  voice and speed are remembered, and nothing is sent anywhere.
- **[Handheld Extended](#addon:handheld-extended)** (`addons/handheld-extended/`): the
  connected handheld worked harder — its own screen live, saved as a PNG, recorded as a
  clip or projected full screen; a file manager with breadcrumbs, several files at a time
  and drag and drop from the computer; documents kept in step on both sides after a dry
  run; the whole handheld backed up and restored as one zip; and the link's counters and
  log to copy into a bug report.
- **Lists & Spreadsheet** fills a formula down a selected block in one go:

:::keys Ctrl+Shift+↓

- **Notes** opens the command palette (`Ctrl+Shift+K`) with the page's own commands in it.
- **Command palette** (`Ctrl+Shift+K`) does more than the menus: it goes to any page or
  problem, inserts the problem's variables and the templates grid's maths, picks the theme,
  maths face, text size, keypad layout and sounds, and fires Axiom's own actions — copy the
  share link, download an `.axiom` file, back up My Documents, What's new, Settings, the
  Add-ons store, the Handheld. The Home menu's items (Status, Restore Factory Defaults,
  Press-to-Test) are listed too, each still showing the keys that reach it. Each row has
  its own actions, worked from the keyboard with `→`: give the command a word of its own
  (an **alias**, shown beside it and found by typing it), record a **shortcut** that runs
  it (`Alt` or `Ctrl` with a key; refused if Axiom or the browser uses it), or **hide** it
  from the list. **Manage commands…** — or typing "manage" — is a settings screen in the
  same palette: every command, hidden ones included, each app's menu built for it so it
  works from Home too. It isn't a launcher — Enter opens the command's alias, shortcut and
  hiding instead of running it — and whatever you change comes back to the list you were
  on, with that command still highlighted. A page jump has no actions, since it belongs to
  the document rather than the palette.
- **Data & Statistics** has the handheld's pointer: hover reads a point, click keeps it,
  drag the plot to pan.
- **Data & Statistics** takes a picture: **doc ▸ Insert ▸ Image…** puts one behind the
  plot, and **menu ▸ Actions ▸ Select Image** moves it with the arrows, sizes it with
  `+` and `−` and takes it off with `Del`; **Actions ▸ Hide Text** hides the page's text
  (`data/image.ts`).
- The installed app opens `.tns` and `.py` files from the file manager, and takes them
  from the share sheet on a phone.
- **Share** (`screen/share-menu.tsx`, `files/share.ts`): a panel under the screen, not on
  the handheld, that carries the whole document in its link — inside the URL's `#=`
  fragment, so it is never sent to a server — with Copy, the system share sheet, email
  and a QR code (none for a link too long to fit one). What a document holds twice (a row
  beside its text, a column's values beside its cells, a list's definition beside its
  column) is left out and put back exactly, and the maths is packed against a frozen
  dictionary, so a link stays short. The same panel saves the document as `.axiom`
  (Axiom's own JSON, with nothing lost) or `.tns`, and **My Documents ▸ Back Up Everything
  (zip)** saves every document the same lossless way. It's hidden in Press-to-Test, where
  nothing goes in or out.
- **Privacy** (`/privacy`, `src/privacy.tsx`): what Axiom does with your information, in
  a plain-language summary first and the full notice after it (`PRIVACY.md`). The
  calculator's new footer carries Axiom's mark, a **Privacy** link to it and a line saying
  it isn't Texas Instruments' project; the notice is the same page, so it opens offline
  like the calculator does.
  The notice covers share links, Lessons and Teacher Kit links, and the student's name in
  a Teacher Kit answer code, and it carries its own last-changed date. The summary no
  longer says only the assistant goes online: packs and What's new reach GitHub too.
- **Themes and maths faces** (`screen/themes.ts`, `math/font.ts`): nine themes — Studio,
  Graphite, Paper, Desk, Dock, Deck, Island, Rail and Split — each laying out the bar,
  keypad and screen and setting the page's colours, and four maths faces — Libertinus (the
  default), STIX Two, Source Serif and Literata — for the screen, the dialogs and the
  assistant. Both are picked in the page's Settings (the gear) or the command palette, and
  the page behind the dialog redraws with the pick.
- **Press-to-Test** (`state/ptt.ts`): **Home ▸ 5 Settings ▸ Press-to-Test…** asks for the
  angle and what to switch off (`isPrime`, vector functions, 3D graphing, Python, the
  assistant), then reloads into the test: the student's documents and recent list use
  their own storage, the screen carries a lock and the time it started, the commands
  switched off are refused wherever they're typed, files can't be brought in, and add-ons
  and packs are off. **Exit Press-to-Test** deletes what was made during it and brings the
  student's documents back. A browser can't stop its data being cleared the way the
  handheld's hardware can, so what this gives a supervisor is a clear, hard-to-fake
  signal.
- **Copy as LaTeX and MathML** (`math/latex.ts`): **doc ▸ Edit ▸ Copy as LaTeX** and
  **Copy as MathML** take the selected part of the entry line or a history row, or the
  whole entry line when nothing is selected; the handheld has neither. Screen readers hear
  history entries as MathML, and LaTeX pasted into the calculator comes back as maths.
- **Sounds** (`sound.ts`): the keypad, menus, dialogs and toasts sound as they happen,
  synthesised in the browser with cuelume's Bubble preset — no audio files, nothing
  fetched. Handheld Setup's **Sounds** turns them off and its Volume slider sets how loud
  they are.
- **Profiles** in the header: a named set of the Document Settings (display digits, angle,
  complex format, calculation mode) with the theme and maths face. Picking one applies it
  to the open document and makes it what new documents start with, so General Mathematics
  and Maths Methods swap in a click. The current settings are saved under a new name, and
  a profile can be updated from the current settings or deleted, from the same menu
  (`state/profiles.ts`, `screen/profiles-menu.tsx`). Saving, updating and deleting one sound
  as they happen.

### Changed

- **What's new after an update** opens on that release alone: no rail of older releases,
  no Older/Newer and no `:::release` jump, since only the one just updated to is news. The
  version in the header still opens the whole list, and `?whatsnew` replays it that way
  (`screen/changelog-panel.tsx`).
- **Printed quizzes and worksheets** read like a test paper: a title, a name line,
  numbered questions, indented options and an answer rule under each short answer. The
  page has no margin of its own, so the browser prints no date, address or page numbers
  on it, and the content carries its own margin (`addons/kit/files.ts`).
- The **keypad** is drawn by Axiom now rather than borrowed from the handheld's artwork,
  and the ABC and QWERTY layouts are the same keys in the same places.
- **Undo** stops at an evaluated line, as the handheld's does: what it defined is already
  in the engine.
- The assistant answers in **Solve, Exam, Guide and Check** modes, each with the tools
  its job needs and no others.
- The assistant keeps a reply's maths when it is copied as LaTeX.

### Fixed

- **Dock** and **Split** now sit centred on the screen: their device has no padding of its
  own, but the page still reserved room for it, so the screen started about 2.5rem in from
  the left with that much empty space beside it — most noticeable with Handheld Setup's
  **Show keypad** off (`screen/themes.ts`, `cas-app.tsx`).
- The keypad's **ctrl** and **shift** click like every other key, and only one of them
  is on at a time: pressing one lets go of the other, whether it was pressed on the
  keypad or held on the keyboard (`keypad/keypad.tsx`).
- An add-on's **size** in the store reads in B or KB when it's under 1 MB, instead of
  always "0.0 MB" (`addons/addons-panel.tsx`).
- A **link that opens in an add-on** (a Lessons lesson, say) now says so in a banner
  across the top and opens that add-on's page in Add-ons by itself, instead of a
  notification that appeared twice; installing it closes the store and starts the link
  straight away, with the banner left behind if the store is closed again
  (`addons/link-banner.tsx`, `addons/addons-panel.tsx`, `cas-app.tsx`).
- **[Read Aloud](#addon:read-aloud)** says where its voices come from and how to get some
  when the list is empty, retries (nudging Chromium into looking), and marks the browser's
  online voices, so one that uses a speech service isn't mistaken for an on-device voice
  (`addons/read-aloud/`).
- A **dialog dropdown** no longer clips its selected text ("Approximate" lost its last
  letters): the field is never narrower than the text it holds, and the dialog widens to
  fit its widest label and value (between 76% and 88% of the screen) so the scrollbar
  keeps its distance (`menus/wizard.tsx`, `finance/finance-solver.tsx`).
- The **Rail** theme puts the header in a column of its own beside the calculator instead
  of a fixed strip over the keypad, so nothing overlaps and the page stays inside the
  window; every header control shares the rail's width, so a long profile name truncates
  rather than widening its button (`screen/themes.ts`, `screen/profiles-menu.tsx`).
  **Desk**'s footer stays at the foot of the page, under the calculator, rather than
  following the bar up to the top.
- A profile's name stays in the header after picking another theme: a profile is current
  when the document settings are its own, and the look is free to change
  (`state/profiles.ts`).
- A **popover** opens inward when its trigger sits at the window's edge, and is never
  taller than the window (a long list scrolls inside it), so the Profiles menu is no
  longer cut off in the Rail theme (`components/motion/popover.tsx`).
- Anything clickable shows a pointer cursor, which the browser no longer gives a `<button>`
  (`src/index.css`).
- The **keypad** shows the keyboard's modifiers: holding ctrl lights `ctrl` (and ctrl then
  a keypad key does its ctrl function, as the keypad's own ctrl does), holding Shift
  lights `shift` and shifts the next keypad key, and holding Delete or Backspace lights
  `del` (`keypad/keypad.tsx`).
- A long dialog (Document Settings, Finance Solver) keeps a gap between its fields and
  the scrollbar, and no dialog casts an offset shadow any more: a plain rule round the
  box, as on the handheld (`menus/scroll.tsx`, `menus/wizard.tsx`,
  `finance/finance-solver.tsx`, `screen/dialogs.tsx`).
- `Enter` on an empty entry line after a long history no longer scrolls the page behind
  the screen.
- A Graphs function that is undefined at a point is no longer joined across the gap.
- `solve(` with a decimal coefficient keeps all 14 digits, as the rest of the calculator
  does.
- A dragged slider on a Graphs page no longer leaves its old value behind in the entry line.
- Saving a document with a Geometry page twice no longer doubles its measurements.
- `binomPdf(` and `binomCdf(` say what they need when a trial count isn't a whole number.
- **[Presenter](#addon:presenter)**'s laser now follows the pointer over the whole
  presenter, the calculator's screen included, and hides the arrow under it (the screen
  is drawn by the shell, so its pointer moves never reached the presenter's own). Its
  header switches give the keyboard back to the calculator after a mouse click, so typing
  works straight after turning Laser, Keystrokes or Keypad on or off.
- **Installing or removing an add-on** no longer waits on the offline cache's background
  fill: the button finishes as soon as that add-on's own files arrive, instead of sitting
  at 30% while the whole build downloads after a deploy (`public/sw.js`, `src/offline.ts`).
- **An add-on's tabs no longer throw their highlight across the panel.** beUI's tab
  indicator is a shared `layoutId`, which animates from where that pill last painted;
  inside a panel that slides, scales or is dragged in, that remembered box is measured
  through the panel's own transform, so the first click after moving it sent the white
  pill in from the panel's edge. The pill is now placed from the selected tab's own
  `offsetLeft`/`offsetWidth`, which the panel's transform never touches
  (`components/motion/tabs.tsx`). It covers every add-on panel that uses tabs — Teacher
  Kit, Practice, Formula Sheets, Presenter, Handheld Extended and Packs. That file had
  also drifted from the registry copy and lost beUI's keyboard focus rings on both the
  pill and underline triggers; they are back.
- The header's **Add-ons** button now drops its word on a narrow window like every other
  header button, leaving only its puzzle icon beside Handheld, Profiles and Settings
  (`addons/addons-panel.tsx`).

### Under the hood

A pack's command is an ordinary function; the calculator hands it a small API and keeps
everything else out of reach:

```ts
axiom.commands.add({
  id: "choose-form",
  title: "Choose Form",
  run: async () => {
    const ans = await axiom.cas.run("factor(x^2 - 5x + 6)");
    axiom.insert(ans.text);
  },
});
```

| Page | What it gained | Where it is |
| --- | --- | --- |
| Graphs | Reshape a curve, Analyze Graph | `menu 4` |
| Lists & Spreadsheet | Fill a block down | `Ctrl+Shift+↓` |
| Geometry | Rotate and dilate by a number | `menu 7` |
| Notes | Maths boxes in the problem's variables | `Ctrl+M` |

:::file features/cas/addons/packs/sandbox-worker.ts

- **Code blocks** load only the syntax highlighting they use: Shiki's full bundle
  brought a chunk for every language and theme, so opening the chat or **What's new**
  fetched and cached hundreds of files. The highlighter now asks for the five languages
  a block can have, in `components/agents/agent-code.tsx`.
- **README** rewritten around what Axiom is now: the add-ons, the handheld link, themes,
  Share and Press-to-Test, with the live site at the top. Its pictures are real
  screenshots made by `scripts/readme-shots.mjs`, which builds a document through the
  assistant's tools (no model or key needed) and replaces the hand-drawn hero and the old
  showcase; `how-it-works.svg` now shows packs, GitHub and the USB link. `package.json`'s `homepage` is
  `https://useaxiom.app`, the one official address, instead of a GitHub Pages one that no
  longer exists.
- Every add-on moved under `features/cas/addons/<id>/`, beside the registry, the API and
  the kit it uses, so the rest of `features/cas/` is the handheld alone. An add-on's `id`
  is still its folder name; `scripts/precache.mjs` now finds the entries one level down
  and still lists each add-on's files apart from the core in `precache.json`.
- **Every native control now has the same interaction states** as beUI's button:
  `focus-visible:ring-2 ring-focus/60` for the keyboard, `hover:opacity-90`,
  `active:opacity-80`, and `disabled:opacity-50 disabled:pointer-events-none` (links use
  `aria-disabled:`). It reaches the keypad key, the menus, the dialogs, the Home rows,
  the file browser, the page apps and every add-on panel. beUI's `Input` gained the same
  hover and pressed tint, and a field with a `label` names itself for a screen reader
  (`components/motion/input.tsx`).
- **Reduced motion**: a transition that changed only a colour, a width or an opacity now
  also carries `motion-reduce:transition-none`, so the system setting switches it off
  without removing the state it shows.
- **Labels**: the fields that had only a placeholder (the model picker, the command
  palette's search, the hidden file pickers) now carry an `aria-label`, so a screen
  reader names them.
- **Type**: copy set at 9–11px in the add-on panels, the assistant, the changelogs and
  the GPL line is 12px, the readable minimum, without changing anything else about the
  line it sits on (`text-[12px]`). A file's two heading levels are semibold against bold
  rather than the same weight (`font-bold` on the top one).
- **Colour**: the purple/indigo gradients the Lessons and Teacher Kit cards wore became
  sky/blue and teal/cyan, and their fuchsia accents moved with them; a hairline badge
  and an icon in the Handheld panel are a step brighter. The store's featured banner uses
  the surface radius and a hairline shadow instead of `rounded-3xl` and `shadow-2xl`.
- **Calculator history**: a row's width measurement keeps its previous state when the
  measurement is unchanged, so redrawing the page while typing no longer schedules a
  second render per row (`calculator/history.tsx`).
- **Command palette**: `menus/command-list.ts` builds the menu and Catalog entries and the
  templates grid; the pages, variables, settings and Axiom actions are `CommandItem`s in
  `cas-app.tsx`. An add-on adds its own through the `commands` prop (`AddonCommand` in
  `addons/api.ts`), calling it again as its state changes — Lessons offers "Record a
  lesson" from anywhere, and opens its panel with it. A command's alias, recorded
  shortcut and hidden state are `pref("palettePrefs")` (`menus/palette-prefs.ts`), applied
  to the items in `cas-app.tsx`; a recorded shortcut runs in `onKeyDown` through
  `extend.ts`'s `comboOf` and `reservedReason`, beside the packs' keys. The settings list
  is its own `settingsItems` (`buildSettingsCommands`), built from a page of every app
  kind (`menusEverywhere`), so it reads the same from Home as from a document.

### Good to know

- [x] Press-to-Test still turns add-ons and packs off
- [x] My Documents survives the browser's clean-ups once you allow it
- [ ] A pack that draws its own panel (not yet — it can add a page instead)

> Packs are third-party code. Axiom asks before one is turned on, a pack can only reach
> the calculator through the permissions its listing names, and Press-to-Test switches
> every add-on off.

---

## [v0.3.0](https://github.com/notnooob/axiom/compare/v0.1.0...v0.3.0) — 2026-09-01

![Axiom 0.3 on the handheld's own keypad](assets/readme/how-it-works.svg)

The release that made Axiom behave like the handheld it copies.

### Added

- **Python** pages, with Pyodide running `ti_draw`, `ti_system` and the other `ti_*` modules.
- **Program Editor**, whose Store goes through the engine's `Define`.
- The **assistant**, with the student's own API key and nothing sent anywhere else.
- **Geometry** transformations with rotation and dilation by a number.

### Changed

- Menus keep the handheld's positions, key for key, so `menu 3 1` is Solve on both.
- Documents save to My Documents in IndexedDB, and the page works offline.

### Fixed

- A `.tns` file with two apps side by side opens as one grouped page again.
- `Ctrl+Z` on a Graphs page no longer undoes an entry that has already been evaluated.
