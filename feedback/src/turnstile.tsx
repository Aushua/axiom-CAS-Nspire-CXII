// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Cloudflare Turnstile on the suggestion form. Its script loads only once
 * someone starts a post; the widget shows while it checks them and is taken
 * off the page as soon as it has a token. A token is good for one post and
 * five minutes, so it's fetched again after four and a half (the widget
 * shows briefly again), and the form remounts this after a failed post
 * (`key`) to get a fresh one. The Worker checks the token (worker/index.ts).
 */
import { useEffect, useRef, useState } from "react";

type Api = { render: (el: HTMLElement, options: Record<string, unknown>) => string; remove: (id: string) => void };
declare global {
  interface Window {
    turnstile?: Api;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const LIFETIME = 270_000;

let loading: Promise<Api> | null = null;
function load(): Promise<Api> {
  loading ??= new Promise<Api>((resolve, reject) => {
    const s = Object.assign(document.createElement("script"), { src: SCRIPT, async: true });
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error()));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error());
    };
    document.head.append(s);
  });
  return loading;
}

export function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (token: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [round, setRound] = useState(0);
  const [passed, setPassed] = useState(false);
  const [failed, setFailed] = useState(false);
  const tell = useRef(onToken);
  tell.current = onToken;

  useEffect(() => {
    let live = true;
    let api: Api | undefined;
    let id: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const drop = () => {
      if (api && id) api.remove(id);
      id = undefined;
    };
    setPassed(false);
    load().then(
      (t) => {
        if (!live || !box.current) return;
        api = t;
        id = t.render(box.current, {
          sitekey: siteKey,
          action: "post",
          theme: "dark",
          size: "flexible",
          callback: (token: string) => {
            setFailed(false);
            setPassed(true);
            tell.current(token);
            drop();
            timer = setTimeout(() => {
              tell.current(null);
              setRound((r) => r + 1);
            }, LIFETIME);
          },
          // Turnstile retries by itself; this only says why Post is still waiting.
          "error-callback": () => setFailed(true),
        });
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      clearTimeout(timer);
      drop();
    };
  }, [siteKey, round]);

  if (passed) return null;
  return (
    <div className="grid gap-1.5">
      <div ref={box} className="min-h-[65px]" />
      {failed && (
        <p role="alert" className="text-[13px] text-rose-300">
          The check that you're a person couldn't finish. Check your connection, or allow challenges.cloudflare.com if something blocks it.
        </p>
      )}
    </div>
  );
}
