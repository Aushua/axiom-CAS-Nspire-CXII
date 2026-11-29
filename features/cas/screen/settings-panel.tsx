// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The page's Settings (the header's gear): the same per-browser setup as
 * Handheld Setup, reachable without the calculator, plus what only the page
 * has: the sounds' volume, keeping My Documents safe from the browser's
 * clean-ups, the keyboard shortcuts, and the GPL's notices (Legal). Every
 * change is saved at once.
 */
import { InlineSlider } from "@/components/motion/range-slider-inline";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { StatefulButton, type ButtonState } from "@/components/motion/button/stateful";
import { CenterMorphModal, CenterMorphModalContent } from "@/components/motion/center-morph-modal";
import { Checkbox } from "@/components/motion/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/motion/radio";
import { cue } from "../sound";
import { Legal } from "./dialogs";
import { SETUP_OPTIONS, type Setup } from "../state/setup";

const MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
const CTRL = MAC ? "⌘" : "Ctrl";

/** keys.ts → keyFromEvent, in words. Ctrl+T and Ctrl+Tab are left out: browsers keep those for their tabs. */
const SHORTCUTS: [string[], string][] = [
  [["Enter"], "Evaluate"],
  [[CTRL, "Enter"], "Evaluate as a decimal"],
  [[CTRL, "M"], "Menu"],
  [["Shift", "F10"], "Context menu"],
  [[CTRL, "K"], "Document menu"],
  [[CTRL, "Shift", "K"], "Command palette"],
  [[CTRL, "I"], "Add a page"],
  [[CTRL, "←"], "Previous page"],
  [[CTRL, "→"], "Next page"],
  [[CTRL, "H"], "Home"],
  [[CTRL, "S"], "Save"],
  [[CTRL, "Z"], "Undo"],
  [[CTRL, "Y"], "Redo"],
  [[CTRL, "/"], "Fraction"],
  [[CTRL, "R"], "Square root"],
  [["Shift", "←"], "Select"],
  [["↑"], "Earlier entries"],
  [["Tab"], "Next field"],
  [["Esc"], "Close or go back"],
];

function Section({ title, children }: { title: string; children: (labelId: string) => ReactNode }) {
  const id = useId();
  return (
    <section className="grid gap-2">
      <h3 id={id} className="text-sm font-medium">
        {title}
      </h3>
      {children(id)}
    </section>
  );
}

function Choice<T extends string>({ labelId, value, options, onChange }: { labelId: string; value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <RadioGroup orientation="horizontal" aria-labelledby={labelId} value={value} onValueChange={(v) => onChange(v as T)}>
      {options.map((o) => (
        <RadioGroupItem key={o} value={o} label={o} />
      ))}
    </RadioGroup>
  );
}

/** Asks the browser to keep this site's storage (My Documents in IndexedDB) when the disk runs low. */
function KeepDocuments() {
  const storage = typeof navigator === "undefined" ? undefined : navigator.storage;
  const [kept, setKept] = useState(false);
  const [state, setState] = useState<ButtonState>("idle");
  useEffect(() => {
    void storage?.persisted?.().then(setKept, () => undefined);
  }, [storage]);
  if (!storage?.persist) return null;
  return (
    <Section title="Documents">
      {() =>
        kept ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Check size={14} aria-hidden className="text-emerald-400" />
            This browser keeps your documents, even when the disk is nearly full.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Browsers can delete a site's saved files when the disk is nearly full. Ask this one to keep My Documents.
            </p>
            <StatefulButton
              variant="secondary"
              size="sm"
              state={state}
              loadingText="Asking"
              errorText="The browser said no"
              className="justify-self-start"
              onClick={() => {
                setState("loading");
                void storage.persist().then(
                  (ok) => (ok ? setKept(true) : setState("error")),
                  () => setState("error"),
                );
              }}
            >
              Keep documents
            </StatefulButton>
            {state === "error" && (
              <p className="text-xs text-muted-foreground">Some browsers decide by themselves. Installing the app, or bookmarking the page, usually changes their mind.</p>
            )}
          </>
        )
      }
    </Section>
  );
}

export function SettingsPanel({ open, onOpenChange, setup, onChange }: { open: boolean; onOpenChange: (o: boolean) => void; setup: Setup; onChange: (next: Setup) => void }) {
  const set = <K extends keyof Setup>(k: K, v: Setup[K]) => onChange({ ...setup, [k]: v });
  return (
    <CenterMorphModal open={open} onOpenChange={onOpenChange}>
      <CenterMorphModalContent ariaLabel="Settings" showCloseButton className="dark max-w-md font-sans text-foreground">
        <div className="grid max-h-[85vh] gap-5 overflow-y-auto p-5">
          <div className="pr-8">
            <h2 className="text-base font-semibold">Settings</h2>
            <p className="mt-1 text-sm text-muted-foreground">Saved in this browser. Handheld Setup (Home, 5 Settings) has the same ones.</p>
          </div>

          <Section title="Sound">
            {() => (
              <>
                <Checkbox label="Sounds" checked={setup.sounds} onCheckedChange={(v) => set("sounds", v)} />
                {/* A sample at the new level once it's let go. */}
                <div onPointerUp={() => cue("select")} onKeyUp={() => cue("select")} className={setup.sounds ? undefined : "opacity-40"}>
                  <InlineSlider
                    label="Volume"
                    aria-label="Volume"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(setup.volume * 100)}
                    disabled={!setup.sounds}
                    format={(v) => `${v}%`}
                    formatValueText={(v) => `${v}%`}
                    onValueChange={(v) => set("volume", v / 100)}
                  />
                </div>
              </>
            )}
          </Section>

          <Section title="Haptics">
            {() => <Checkbox label="Vibrate on key presses" description="On phones that can." checked={setup.haptics} onCheckedChange={(v) => set("haptics", v)} />}
          </Section>

          <Section title="Animations">
            {(id) => <Choice labelId={id} value={setup.motion} options={SETUP_OPTIONS.motion} onChange={(v) => set("motion", v)} />}
          </Section>

          <Section title="Text size">{(id) => <Choice labelId={id} value={setup.text} options={SETUP_OPTIONS.text} onChange={(v) => set("text", v)} />}</Section>

          <Section title="Keypad">
            {(id) => (
              <>
                <Checkbox label="Show the keypad" description="On large screens; a phone always shows it." checked={setup.showKeypad} onCheckedChange={(v) => set("showKeypad", v)} />
                <Choice labelId={id} value={setup.keypad} options={SETUP_OPTIONS.keypad} onChange={(v) => set("keypad", v)} />
              </>
            )}
          </Section>

          <KeepDocuments />

          <details className="group">
            <summary className="cursor-pointer text-sm font-medium">Keyboard shortcuts</summary>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {SHORTCUTS.map(([keys, what]) => (
                <div key={what} className="contents">
                  <dt className="flex gap-1">
                    {keys.map((k) => (
                      <kbd key={k} className="rounded border border-border bg-muted/60 px-1.5 font-sans text-xs leading-5">
                        {k}
                      </kbd>
                    ))}
                  </dt>
                  <dd className="m-0 text-muted-foreground">{what}</dd>
                </div>
              ))}
            </dl>
          </details>

          <Legal />
        </div>
      </CenterMorphModalContent>
    </CenterMorphModal>
  );
}
