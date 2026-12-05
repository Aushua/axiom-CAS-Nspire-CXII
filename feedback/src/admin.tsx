// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * /admin: where the maintainer signs in as Axiom. Nothing on the board links
 * here and search engines are asked to skip it; the password is the Worker's
 * ADMIN_PASSWORD secret, and attempts are rate-limited by the Worker.
 */
import { useEffect, useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { Button, ButtonLink } from "@/components/motion/button/base";
import { Input } from "@/components/motion/input";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { api } from "./api";
import { go, navigate } from "./router";
import { CARD, ICON_URL , SQUARE } from "./ui";

export function AdminPage({ admin, onChange }: { admin: boolean; onChange: (admin: boolean) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const meta = Object.assign(document.createElement("meta"), { name: "robots", content: "noindex, nofollow" });
    document.head.append(meta);
    return () => meta.remove();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError(null);
    try {
      await api.login(password);
      onChange(true);
      toast.success("Signed in as Axiom.");
      go("/");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn(CARD, "mx-auto mt-8 grid max-w-sm gap-5 p-6")}>
      <div className="flex items-center gap-3">
        <img src={ICON_URL} alt="" className="size-8 rounded-md" />
        <div>
          <h1 className="text-[15px] font-semibold text-neutral-50">Sign in as Axiom</h1>
          <p className="text-[13px] text-neutral-400">For the maintainer only.</p>
        </div>
      </div>
      {admin ? (
        <div className="grid gap-3">
          <p className="text-[14px] text-neutral-300">You're signed in. Moderation shows on each post, and the roadmap's cards can be dragged.</p>
          <ButtonLink href="/roadmap" onClick={navigate("/roadmap")} size="sm" className={cn(SQUARE, "justify-self-start")}>
            Open the roadmap
          </ButtonLink>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <Input
            type="password"
            label="Password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            autoFocus
            error={error ?? undefined}
            leftIcon={<KeyRound size={14} aria-hidden />}
            classNames={{ field: "rounded-md" }}
          />
          <Button className={SQUARE} type="submit" disabled={busy || !password}>
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      )}
    </div>
  );
}
