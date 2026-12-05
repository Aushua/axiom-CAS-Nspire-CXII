// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Feature requests: the box to suggest one, the filter, sort and search, and
 * the list. The whole board arrives at once and is sorted here (shared/rank.ts),
 * so changing the order or the filter is instant. The choices are kept for the
 * visit, so going back from a request finds the list as it was left.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownUp, Filter, Lightbulb, MessageSquare, Plus, Search, SearchX } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/motion/dropdown-menu";
import { Input } from "@/components/motion/input";
import { Loader } from "@/components/motion/loader";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { SORTS, countByStatus, rank, similar, type Sort } from "../shared/rank";
import { LIMITS, STATUSES, STATUS_LABEL, type PostSummary, type Status } from "../shared/types";
import { api } from "./api";
import { go, navigate } from "./router";
import { Turnstile } from "./turnstile";
import { Ago, CARD, Empty, FIELD, FilePicker, Name, PostingAs, StatusBadge, VoteChip, useMyName } from "./ui";

const PAGE = 30;
// Kept across visits to a request and back (not across reloads).
const kept = { sort: "trending" as Sort, statuses: [] as Status[], query: "" };

export function Board({ admin, siteKey }: { admin: boolean; siteKey: string | null }) {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState(kept.sort);
  const [statuses, setStatuses] = useState(kept.statuses);
  const [query, setQuery] = useState(kept.query);
  const [shown, setShown] = useState(PAGE);
  Object.assign(kept, { sort, statuses, query });

  useEffect(() => {
    api.posts().then(setPosts, (e: Error) => setError(e.message));
  }, []);

  const list = useMemo(() => (posts ? rank(posts, sort, statuses, query) : []), [posts, sort, statuses, query]);
  const counts = useMemo(() => countByStatus(posts ?? [], query), [posts, query]);
  const replace = (p: PostSummary) => setPosts((ps) => ps && ps.map((x) => (x.id === p.id ? p : x)));
  const toggleStatus = (s: Status) => setStatuses((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="sr-only">Feature requests</h1>
      <Composer admin={admin} siteKey={siteKey} posts={posts ?? []} />

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <DropdownMenu sound>
          <DropdownMenuTrigger>
            <Button variant="secondary" size="sm" aria-label={`Filter by status${statuses.length ? `, ${statuses.length} chosen` : ""}`}>
              <Filter size={14} aria-hidden />
              {statuses.length ? `Status · ${statuses.length}` : "Filter"}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            <DropdownMenuLabel>Status</DropdownMenuLabel>
            {STATUSES.map((s) => (
              <DropdownMenuCheckboxItem key={s} checked={statuses.includes(s)} onCheckedChange={() => toggleStatus(s)}>
                <span className="flex-1">{STATUS_LABEL[s]}</span>
                <span className="mr-2 tabular-nums text-neutral-400">{counts[s] ?? 0}</span>
              </DropdownMenuCheckboxItem>
            ))}
            {statuses.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem checked={false} onCheckedChange={() => setStatuses([])} closeOnSelect>
                  Show every status
                </DropdownMenuCheckboxItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu sound>
          <DropdownMenuTrigger>
            <Button variant="secondary" size="sm">
              <ArrowDownUp size={14} aria-hidden />
              {SORTS[sort]}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-48">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as Sort)}>
              {(Object.keys(SORTS) as Sort[]).map((s) => (
                <DropdownMenuRadioItem key={s} value={s} closeOnSelect>
                  {SORTS[s]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <Input
          type="search"
          value={query}
          onChange={setQuery}
          placeholder="Search requests"
          aria-label="Search requests"
          leftIcon={<Search size={14} aria-hidden />}
          className="ml-auto w-full sm:w-64"
          classNames={{ field: "h-8" }}
        />
      </div>

      <div className="mt-4">
        {error ? (
          <Empty icon={SearchX} title="The board didn't load">
            {error}
          </Empty>
        ) : !posts ? (
          <div className="grid place-items-center py-16">
            <Loader size={24} label="Loading requests" />
          </div>
        ) : posts.length === 0 ? (
          <Empty icon={Lightbulb} title="No requests yet">
            Be the first: tell us what Axiom should do next.
          </Empty>
        ) : list.length === 0 ? (
          <Empty icon={SearchX} title="Nothing matches">
            Try other words, or show every status.
          </Empty>
        ) : (
          <>
            <ul className="grid gap-3">
              {list.slice(0, shown).map((p) => (
                <PostCard key={p.id} post={p} onChange={replace} />
              ))}
            </ul>
            {list.length > shown && (
              <div className="mt-6 flex justify-center">
                <Button variant="ghost" size="sm" onClick={() => setShown((n) => n + PAGE)}>
                  Show more
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function PostCard({ post: p, onChange }: { post: PostSummary; onChange: (p: PostSummary) => void }) {
  return (
    <li className={cn(CARD, "relative flex gap-4 p-4 transition-colors hover:border-white/20 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-focus")}>
      <div className="relative z-10">
        <VoteChip post={p} onChange={onChange} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-[16px] leading-snug font-semibold text-pretty text-neutral-50">
          {/* The link covers the card, so anywhere but the vote opens it. */}
          <a href={`/posts/${p.id}`} onClick={navigate(`/posts/${p.id}`)} className="outline-none after:absolute after:inset-0 after:rounded-xl">
            {p.title}
          </a>
        </h2>
        {p.excerpt && <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed break-words text-neutral-400">{p.excerpt}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-neutral-400">
          {p.status !== "open" && <StatusBadge status={p.status} />}
          <span className="inline-flex items-center gap-1 tabular-nums" aria-label={`${p.comments} comments`}>
            <MessageSquare size={13} aria-hidden />
            {p.comments}
          </span>
          <span>
            <Name author={p} /> · <Ago ms={p.created} />
          </span>
        </div>
      </div>
    </li>
  );
}

/** The suggestion box: a title line that opens into the whole form once it's used. */
/** The suggestion box. Anyone but Axiom passes Turnstile before Post works. */
function Composer({ admin, siteKey, posts }: { admin: boolean; siteKey: string | null; posts: PostSummary[] }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  // A new widget (and token) after a post that failed, as the old token may be spent.
  const [attempt, setAttempt] = useState(0);
  const needsCheck = !admin;
  const name = useMyName();
  const titleRef = useRef<HTMLInputElement>(null);
  const alike = useMemo(() => (open ? similar(posts, title) : []), [open, posts, title]);
  const short = title.trim().length < LIMITS.title[0];

  const reset = () => {
    setTitle("");
    setBody("");
    setFiles([]);
    setOpen(false);
    setToken(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (short || busy) return;
    setBusy(true);
    const form = new FormData();
    form.set("title", title);
    form.set("body", body);
    if (token) form.set("cf-turnstile-response", token);
    for (const f of files) form.append("files", f);
    try {
      const { id } = await api.create(form);
      toast.success("Posted. Thanks for the idea!");
      reset();
      go(`/posts/${id}`);
    } catch (err) {
      toast.error((err as Error).message);
      setToken(null);
      setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={cn(CARD, "p-2 transition-colors", open && "border-white/20")} aria-label="Suggest a feature">
      <label className="flex items-center gap-3 px-3 py-2">
        <Plus size={18} aria-hidden className="shrink-0 text-focus" />
        <span className="sr-only">Title</span>
        <input
          ref={titleRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={() => setOpen(true)}
          maxLength={LIMITS.title[1]}
          placeholder="Suggest a feature"
          className="w-full bg-transparent text-[16px] text-neutral-50 outline-none placeholder:text-neutral-400"
        />
      </label>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="grid gap-3 px-3 pt-1 pb-2"
          >
            {alike.length > 0 && (
              <div className="rounded-lg bg-white/[0.04] p-3">
                <p className="text-[13px] text-neutral-400">Already asked? Vote for it instead:</p>
                <ul className="mt-2 grid gap-1">
                  {alike.map((p) => (
                    <li key={p.id}>
                      <a href={`/posts/${p.id}`} onClick={navigate(`/posts/${p.id}`)} className="flex items-center gap-2 rounded text-[14px] text-neutral-200 hover:text-neutral-50 hover:underline focus-visible:outline-2 focus-visible:outline-focus">
                        <span className="w-10 shrink-0 tabular-nums text-neutral-400">▲ {p.votes}</span>
                        <span className="truncate">{p.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <label className="grid gap-1.5">
              <span className="text-[13px] font-medium text-neutral-300">Tell us more</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={5}
                maxLength={LIMITS.body}
                placeholder="What would you use it for? What happens now, and what should happen instead?"
                className={cn(FIELD, "resize-y")}
              />
            </label>
            <FilePicker files={files} onChange={setFiles} disabled={busy} />
            {needsCheck && siteKey && <Turnstile key={attempt} siteKey={siteKey} onToken={setToken} />}
            {needsCheck && !siteKey && <p className="text-[13px] text-neutral-400">Posting is switched off for a moment. Try again later.</p>}
            <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.07] pt-3">
              <PostingAs name={name} admin={admin} />
              <div className="ml-auto flex gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={reset}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={short || busy || (needsCheck && !token)}>
                  {busy ? "Posting…" : "Post"}
                </Button>
              </div>
            </div>
            {short && title.length > 0 && <p className="-mt-1 text-[13px] text-neutral-400">Keep going: add a few more words to the title.</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
