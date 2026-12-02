# Making packs

A **pack** changes how Axiom works for the people who install it, never how it does the maths. It can add:

- commands, in a **Packs** menu (after the page's own menu items) and in the command palette;
- key combinations;
- dialogs;
- forms for answers, and other ways of working.

Packs live in GitHub repos. Students turn Packs on in the Add-ons store's **Packs** tab (it's off until they do, and they're warned first), then add a repo under Get packs, see every pack in it at once, and install the ones they want.

`docs/packs-example/` is a complete repo to copy: its **VCE Forms** pack makes Alt+Enter offer the entry line in other forms (proper fraction, factorised, turning point …). Push that folder to a GitHub repo of your own and it works as it is.

## A repo

```
axiom-store.json          the index: required, in the repo's root
packs/
  my-pack/
    pack.json             what the pack is and adds
    main.js               its script (optional)
    README.md             docs shown on its page (optional)
    screenshots/1.png     (optional)
```

The folder names under the root are up to you: the index gives each pack's `path`.

### `axiom-store.json`

This one file is everything the store shows before anything is installed. It's one request, so a repo lists at once.

```json
{
  "name": "VCE Packs",
  "author": "Your name",
  "description": "Forms and shortcuts for Methods and Specialist.",
  "packs": [
    {
      "id": "my-pack",
      "path": "packs/my-pack",
      "name": "My Pack",
      "description": "One or two sentences for the store.",
      "author": "Your name",
      "version": "1.0.0",
      "permissions": ["entry", "cas"]
    }
  ]
}
```

- `id`: lower-case letters, digits and dashes. It must be unique in the repo.
- `permissions`: everything the pack asks for. Installing is refused if `pack.json` asks for more, so the store never shows less than a pack can do.
- `version`: change it when you publish a change. Students' **Check for updates** compares it.

### `pack.json`

```json
{
  "id": "my-pack",
  "name": "My Pack",
  "version": "1.0.0",
  "author": "Your name",
  "description": "Shown at the top of its page.",
  "permissions": ["entry", "cas"],
  "main": "main.js",
  "commands": [
    { "id": "go", "label": "Do the thing…", "description": "What it does", "apps": ["calculator"] },
    { "id": "deg", "label": "Insert °", "insert": "°", "menu": false }
  ],
  "keybinds": [{ "keys": "Alt+G", "command": "go" }],
  "settings": [
    { "key": "style", "label": "Style", "type": "select", "options": ["Short", "Long"], "default": "Short" },
    { "key": "loud", "label": "Say when done", "type": "toggle", "default": true },
    { "key": "name", "label": "Your name", "type": "text" }
  ],
  "docs": ["README.md"],
  "screenshots": ["screenshots/1.png"]
}
```

**Commands**
- `menu` and `palette` default to `true`.
- `apps` limits a command to some page kinds: `calculator`, `graphs`, `lists`, `datastats`, `notes`, `geometry`, `python`, `program`.
- A command with `insert` types that text, with no script needed. Any other command is run by your script (`axiom.commands.handle`).

**Keybinds**
- A keybind can be any combination the calculator leaves free.
- Refused combinations:
  - the handheld's and Axiom's own shortcuts, such as Ctrl+Enter, Ctrl+M and Ctrl+S;
  - ones the browser keeps, such as Ctrl+W, Ctrl+T and F5;
  - a key with no Ctrl or Alt (except F-keys).
- If two packs want the same combination, the first installed keeps it.
- Students can rebind or switch off any of your keys, and their choice wins.
- A key only works on the pages its command's `apps` allow. Anywhere else, the key does what it normally does.

**Files**
- Every file (`main`, `docs`, `screenshots`) is a path inside the pack's folder.
- Docs are Markdown, shown as text: headings, lists, tables, bold, italic and code. Links and images aren't shown.
- Limits: 512 KB a file, 4 MB a pack.

## The script

`main.js` runs in its own JavaScript engine (QuickJS, compiled to WebAssembly) in a worker:

- **What it has:** the language (ES2023: async/await, classes, Map, JSON …) and one global, `axiom`. There's no `fetch`, DOM, storage, `setTimeout` or `import`, so a pack can't reach the internet or read anything it isn't given.
- **Time limit:** each call into your script has about **2 seconds** of computing time (time spent waiting on `await` doesn't count). A pack that runs longer is stopped, and the student is told.
- **Errors and logs:** a script error, and anything you `console.log`, shows in the pack's **Console** on its entry in Add-ons ▸ Packs. That's your debugger.

Every `axiom` call returns a promise, so `await` it.

### Commands and keys

```js
axiom.commands.handle("go", async () => { … });            // the code for a command in pack.json
await axiom.commands.register("hi", fn, { label: "Hi", menu: true, palette: true, apps: ["calculator"] });
await axiom.commands.unregister("hi");
await axiom.commands.run("go");
await axiom.keys.bind("Alt+Shift+H", "hi");                 // throws why, if the combination isn't free
await axiom.keys.unbind("Alt+Shift+H");
await axiom.keys.press(["menu", "3", "1"]);                 // needs "keys"
```

`keys.press` takes:
- single characters;
- `{ text: "…" }`;
- the named keys `enter`, `approx`, `backspace`, `delete`, `left`, `right`, `up`, `down`, `home`, `end`, `tab`, `esc`, `menu`, `ctxmenu`, `vars`, `doc`, `clear`, `insertPage`, `prevPage`, `nextPage`, `table`, `selectAll`, `undo`, `redo`, `selectLeft`, `selectRight`, `scratchpad` and `switchApp`.

### Dialogs

```js
const r = await axiom.ui.dialog({
  title: "Choose Form",
  body: ["Pick a form.", { math: "x^2+5*x+6" }],
  fields: [
    { type: "select", key: "form", label: "Form:", value: "f",
      options: [{ label: "Factorised", value: "f", preview: "(x+2)*(x+3)" }, "Expanded"] },
    { type: "number", key: "n", label: "Places:", value: "3", required: true },
    { type: "checkbox", key: "keep", label: "Remember this", value: true },
    { key: "note", label: "Note:", placeholder: "optional" },
  ],
  buttons: ["Apply", "Preview", "Cancel"],
});
// r: { button: "Apply", values: { form: "f", n: 3, keep: true, note: "" } }, or null if cancelled
```

The dialog is drawn in the calculator's own dialog style.

**Body:** words, or `{ math }` drawn as maths.

**Field types:**
- `text`, the default;
- `number`, which comes back as a number (`NaN` if empty);
- `math`;
- `select` or `radio`, a dropdown. An option's `preview` is drawn as maths under it while it's chosen.
- `checkbox`.

**Buttons:** the first is Enter's, and Esc cancels.

**Shortcuts:**
- `axiom.ui.confirm(text, title?)` returns `true` or `false`.
- `axiom.ui.choose(title, options, label?)` returns the chosen value, or `null`.
- `axiom.ui.prompt(title, label?, value?)` returns the text, or `null`.
- `axiom.ui.toast(text, "info" | "success" | "error")`.

### The calculator

```js
await axiom.entry.get();              // the Calculator page's entry line, as text          (entry)
await axiom.entry.set("factor(x^2-1)");                                                   // (entry)
await axiom.entry.insert("√(");       // types at the cursor, on any page with an entry   (entry)
await axiom.entry.evaluate();         // presses Enter: { ok, input, output } or { ok: false, error } (entry)
await axiom.cas.run("factor(x^2-1)"); // { ok, text }: worked out, not added to history     (cas)
await axiom.page.read();              // the page described in words                      (read)
await axiom.page.lastAnswer();        // the last answer on the Calculator page, or null  (read)
```

**`cas.run`** never stores anything. A command with `:=`, `→`, `Define` or another command that changes the document is refused. To give a student a result in history, use `entry.set` and then `entry.evaluate`, so they see the command that gave it.

### Events, settings, storage

```js
axiom.on("evaluated", ({ input, output }) => { … });   // after each Calculator entry (needs "read")
axiom.on("pageChanged", ({ page, kind }) => { … });
await axiom.settings.get("style");      // the student's value, or the default
await axiom.settings.get();             // all of them
await axiom.storage.set("last", { … }); // the pack's own, kept in this browser (JSON, 64 KB a value, 256 keys)
await axiom.storage.get("last");
await axiom.storage.delete("last");
await axiom.storage.keys();
await axiom.sleep(500);
axiom.pack;                             // { id, name, version }
```

## Permissions

| Permission | Lets the pack |
|---|---|
| `entry` | read and change the entry line, and enter it |
| `cas` | work things out with the engine, without touching history or variables |
| `read` | read the page in words and the last answer; listen for `evaluated` |
| `keys` | press calculator keys as the student would |

Without any permissions, a pack can still:
- add commands, keys, dialogs, toasts and settings;
- use its own storage;
- listen for `pageChanged`.

Ask for as little as you need: the store shows every permission before install.

## Publishing and updating

1. Push the repo to GitHub. It must be public.
2. Tell people to paste its address (`https://github.com/you/repo`, or `you/repo`) into Add-ons ▸ Packs ▸ Get packs ▸ Add a repo.
3. To publish a change, bump the pack's `version` in both files and push.

Students press ⟳ on the repo to see that an update is available. Installing pins the commit, so their copy doesn't change until they update. If an update asks for a new permission, the student is shown it before updating.

## Getting listed as official

Repos Axiom has reviewed are listed for everyone and marked **Reviewed**. Each one is pinned to the exact commit that was read.

To be listed, open a pull request that adds your repo and commit to `OFFICIAL_REPOS` in `features/cas/addons/packs/official.ts`. A new commit needs a new review.
