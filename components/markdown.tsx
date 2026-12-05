// The assistant's replies: Streamdown (streaming-safe markdown) with KaTeX for $…$ and $$…$$.
// While a reply streams, each new word fades in (opacity only, so it never moves or reflows the line)
// on the strong ease-out; there's no caret, as the arriving words already mark where the reply is.
// With onPageLink, a page link (#axiom-page-N, made by features/cas/addons/ai/page-links.ts) opens that page;
// a citation (#axiom-cite-N) is beUI's numbered marker; every other link renders as Streamdown's own. Code blocks are beUI's CodeBlock, like the tool results.
import * as React from "react"
import { createMathPlugin } from "@streamdown/math"
import { defaultComponents, Streamdown, type Components, type StreamdownProps } from "streamdown"
import "katex/dist/katex.min.css"
import "streamdown/styles.css"

import { cn } from "@/lib/utils"
import { CodeBlock } from "@/components/agents/code-block"
import { Citation } from "@/components/agents/citations"

const math = createMathPlugin({ singleDollarTextMath: true })

const PAGE = /^#axiom-page-(\d+)$/
// A citation's marker (#axiom-cite-N, made by features/cas/addons/ai/citations.ts), drawn as beUI's Citation.
const CITE = /^#axiom-cite-(\d+)$/

/** What a reply's citation markers need: the list's id prefix, each source's name, and what a click does. */
export type MarkdownCites = { prefix: string; titles: string[]; open: (k: number) => void }

export function Markdown({
  children,
  streaming = false,
  className,
  onPageLink,
  cites,
  renderLink,
  rehypePlugins,
}: {
  children: string
  streaming?: boolean
  className?: string
  onPageLink?: (page: number) => void
  cites?: MarkdownCites
  /** Draws a link the reply owns (a changelog's `#addon:lessons`); undefined hands it back to Streamdown. */
  renderLink?: (href: string, children: React.ReactNode) => React.ReactNode
  /** For text written by strangers (the feedback board): leave out Streamdown's `raw` and raw HTML shows as text; harden limits images and links. */
  rehypePlugins?: StreamdownProps["rehypePlugins"]
}) {
  // The newest handler, read at click time, so the components (and the parsed reply) stay the same between renders.
  const handler = React.useRef(onPageLink)
  handler.current = onPageLink
  const cited = React.useRef(cites)
  cited.current = cites
  const linker = React.useRef(renderLink)
  linker.current = renderLink
  const components = React.useMemo<Components>(
    () => ({
      code: (props) => {
        // Streamdown marks a fenced block with data-block; inline code stays its own.
        if (!("data-block" in props)) return <defaultComponents.code {...props} />
        const lang = /language-(\w+)/.exec(props.className ?? "")?.[1]
        return (
          <CodeBlock
            code={String(props.children ?? "").replace(/\n$/, "")}
            // `ts` is the fence most writers reach for; the highlighter spells it out.
            language={lang === "ts" ? "typescript" : lang === "json" || lang === "bash" ? lang : "text"}
            showLineNumbers={false}
            wrap
            className="rounded-xl"
          />
        )
      },
      a: (props) => {
        const c = CITE.exec(props.href ?? "")
        if (c) {
          const k = Number(c[1])
          const now = cited.current
          if (!now) return null
          return (
            <Citation
              citationId={`c${k}`}
              index={k + 1}
              idPrefix={now.prefix}
              label={`Source ${k + 1}: ${now.titles[k] ?? ""}, open it on the calculator`}
              onClick={() => cited.current?.open(k)}
            />
          )
        }
        const m = PAGE.exec(props.href ?? "")
        if (!m || !handler.current) {
          const custom = linker.current?.(props.href ?? "", props.children)
          return custom === undefined ? <defaultComponents.a {...props} /> : <>{custom}</>
        }
        return (
          <a
            href={props.href}
            onClick={(e) => {
              e.preventDefault()
              handler.current?.(Number(m[1]))
            }}
            className="font-medium text-sky-300 underline decoration-sky-300/40 underline-offset-2 transition-colors hover:decoration-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 active:opacity-80 aria-disabled:opacity-50 aria-disabled:pointer-events-none"
          >
            {props.children}
          </a>
        )
      },
    }),
    []
  )
  return (
    <Streamdown
      className={cn(
        "text-sm leading-relaxed text-foreground [&_.katex]:text-[1.08em] [&_.katex-display]:my-2 [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_strong]:font-semibold [&_p]:my-0 [&>*+*]:mt-2",
        className
      )}
      plugins={{ math }}
      components={components}
      rehypePlugins={rehypePlugins}
      isAnimating={streaming}
      animated={{ animation: "fadeIn", duration: 280, easing: "cubic-bezier(0.23, 1, 0.32, 1)", sep: "word", stagger: 24 }}
      controls={false}
    >
      {children}
    </Streamdown>
  )
}
