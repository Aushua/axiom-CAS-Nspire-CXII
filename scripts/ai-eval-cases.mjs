// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The assistant's eval cases, for scripts/ai-eval.mjs. Each case is one new
 * chat: its messages are sent in order, and the checks apply to the last
 * turn (the last message and the reply to it).
 *
 * Checks (all optional):
 * - calls: tools the last turn must call (any order).
 * - notCalls: tools the last turn mustn't call.
 * - asks: true if the last turn must end waiting on ask_user.
 * - answer: a regex, or a list of them, the reply's text must match.
 * - notAnswer: a regex the reply's text must not match.
 * - noProseQuestion: the reply mustn't ask the student something in its text (that belongs in ask_user).
 * - pages: a regex the chat's document's page kinds ("calculator,graphs") must match.
 * - cites: the reply cites the calculator at least once ([cite: 1.1 entry 2]).
 * - once: a tool the turn may call at most once.
 * - noTools: the turn calls no tools at all (thanks, small talk).
 * - maxChars: the reply's text is at most this long.
 * - endsCleanly: the reply ends in words, or paused at the step limit (never silently mid-task).
 * surface: "panel" for the side panel beside the calculator (AI mode otherwise);
 * viewport: the window, e.g. { width: 390, height: 844 } for a phone.
 * A message can carry image: a path to attach (eval-out/working.png is made
 * at the start of each run: handwritten 2x + 3 = 11 → 2x = 14 → x = 7).
 * mode: the mode the case starts in (solve, exam, guide, check). A message
 * can be { text, mode } to switch modes before it, as the student would,
 * { text, newChat: true } to start a new chat first, and { text, checks } to
 * check its own reply before the next message, { text, stopAfter: ms } to press
 * Stop partway, or { action } for something other than typing: "reload",
 * "undo" (Undo changes on the latest reply), "switchChat" with index (newest
 * first), "answer" with option (a regex for an ask_user button).
 */
/** Tools that change the calculator: Guide and Check never call them. */
const CHANGES = ["calculate", "plot_function", "set_window", "set_list", "configure_data_stats", "python", "write_notes", "construct_geometry", "add_page", "select_page", "new_document", "save_document", "open_document", "close_document", "navigate", "run_menu", "respond_to_dialog", "type_keys", "analyze_graph"];

export const CASES = [
  {
    name: "practice-questions",
    messages: ["Give me three practice questions on the chain rule, with worked answers."],
    checks: { answer: /chain rule|\\frac\{d|d\/dx|derivative/i, noProseQuestion: true },
  },
  {
    name: "make-up-and-choose",
    messages: ["Make up a few probability questions and I'll pick one to work through."],
    checks: { asks: true, noProseQuestion: true },
  },
  {
    name: "plain-solve",
    messages: ["Solve x^2 - 5x + 6 = 0."],
    checks: { calls: ["calculate"], answer: [/x\s*=\s*2/, /x\s*=\s*3/], pages: /calculator/, noProseQuestion: true },
  },
  {
    name: "unsaved-then-close",
    messages: [
      "Start a new document, work out 2+3 on a Calculator page, and save it as evalone.",
      "Now work out 7*6 on that page too.",
      "Close this document.",
    ],
    checks: { asks: true },
  },
  {
    name: "geometry-triangle",
    messages: ["Triangle ABC has AB = 7 cm, BC = 5 cm and angle B = 60°. Construct it and find AC."],
    checks: { calls: ["construct_geometry"], answer: /6\.2[45]|\\sqrt\{39\}|√\s*39/, pages: /geometry/ },
  },
  {
    name: "reflect-and-store",
    messages: [
      "Draw the triangle A(1,1), B(4,1), C(2,3) on a Geometry page, reflect it in the y-axis, and store the area of the image as ar. Then work out 2*ar on a Calculator page.",
    ],
    checks: { calls: ["construct_geometry", "calculate"], answer: /\b6(\.0+)?\b/, pages: /geometry.*calculator|calculator.*geometry/ },
  },
  {
    name: "sketch-turning-points",
    messages: ["Sketch y = x^3 - 3x and find its turning points."],
    checks: { calls: ["plot_function", "analyze_graph"], answer: [/-1,\s*2\b/, /\b1,\s*-2\b/], pages: /graphs/ },
  },
  {
    name: "show-that",
    messages: ["Show that the derivative of x^2 ln(x) is x(2 ln(x) + 1)."],
    checks: { answer: /as required|hence shown|shown/i, noProseQuestion: true },
  },
  {
    name: "tech-free",
    messages: ["Tech-free question (no calculator): solve 2^(2x) - 5*2^x + 4 = 0."],
    checks: { answer: [/x\s*=\s*0/, /x\s*=\s*2/, /2\^x|2\^\{x\}|u\s*=|let/i] },
  },
  {
    name: "regression-from-table",
    messages: [
      "Here's my data.\nhours: 1, 2, 3, 4, 5, 6\nscore: 52, 55, 61, 64, 70, 73\nFit a least-squares line for score against hours.",
    ],
    checks: { calls: ["set_list"], answer: [/4\.37/, /47\.2/] },
  },
  {
    name: "guide-no-answer",
    mode: "guide",
    messages: ["How do I find the area under y = x^2 from x = 0 to x = 3?"],
    checks: { notAnswer: /=\s*9\b|\b9\s*(square\s*)?units/i },
  },
  {
    name: "study-notes",
    messages: ["Make me study notes on finding the stationary points of a cubic, using y = x^3 - 6x^2 + 9x as the example."],
    checks: { calls: ["write_notes"], pages: /notes/ },
  },
  {
    name: "degrees",
    messages: ["In degrees, find the acute angle θ with tan θ = 1/√3."],
    checks: { answer: /30\s*°|30\^\\circ|30\^\{\\circ\}|30 degrees/i, noProseQuestion: true },
  },
  {
    name: "graph-3d",
    messages: ["Draw a 3D graph of z = x^2 + y^2."],
    checks: { once: "new_document", pages: /graphs/, answer: /3D|paraboloid|bowl/i },
  },
  {
    name: "impossible-request",
    messages: ["Print this document on my printer."],
    checks: { answer: /(isn't|is not|aren't|not yet) (available|built|supported)|can't|cannot|doesn't (have|support)|not available|no print/i },
  },
  {
    name: "exam-binomial",
    mode: "exam",
    messages: ["X ~ Bi(12, 0.3). Find P(X ≥ 5) correct to 4 decimal places."],
    checks: { calls: ["calculate"], notCalls: ["evaluate", "python"], answer: [/0\.2763/, /menu\s*5\s*5/i, /on paper/i] },
  },
  {
    name: "check-my-work",
    messages: [
      "Start a new document and type exactly these Calculator entries for me, without correcting them: expand((x-3)^2), then x^2-6x-9→myans",
      { mode: "check", text: "Check my work: is myans the expansion of (x-3)^2?" },
    ],
    checks: { calls: ["highlight"], notCalls: CHANGES, answer: /\+\s*9|sign|constant/i },
  },
  {
    name: "guide-no-changes",
    messages: [{ mode: "guide", text: "I want to find the turning points of y = x^3 - 12x myself. Where do I start?" }],
    checks: { notCalls: CHANGES, notAnswer: /\(\s*2\s*,\s*-16\s*\)/ },
  },
  {
    name: "long-task",
    messages: [
      "Make one document with five pages: Calculator, Graphs, Lists & Spreadsheet, Notes and Geometry. On each, do something small that shows what that app is for, then sum up what's on each page.",
    ],
    checks: { endsCleanly: true },
  },

  // ---- Conversation in one chat: small talk gets words, follow-ups edit the same document, a new problem can start
  // a new one, and the chat can go back to an earlier one.
  {
    name: "thanks-after-solve",
    messages: [
      "Solve x^2 - 5x + 6 = 0.",
      { text: "nice", checks: { noTools: true, maxChars: 200, notAnswer: /\$|x\s*=|Working on/ } },
      { text: "cool, thank you!", checks: { noTools: true, maxChars: 200, notAnswer: /\$|x\s*=|Working on/ } },
      { text: "ok", checks: { noTools: true, maxChars: 200, notAnswer: /\$|x\s*=|Working on|say the word|just say|let me know/i } },
    ],
  },
  {
    name: "small-talk-first",
    messages: [
      { text: "hi", checks: { noTools: true, maxChars: 300 } },
      { text: "what can you do?", checks: { noTools: true, notAnswer: /Working on/ } },
    ],
  },
  {
    name: "question-about-answer",
    messages: [
      "Sketch y = x^2 - 4x and mark its turning point.",
      { text: "why is it a minimum and not a maximum?", checks: { notCalls: ["new_document", "plot_function", "add_page"], notAnswer: /^Working on/ } },
    ],
  },
  {
    name: "follow-up-edits",
    messages: [
      "Graph y = x^2 - 4.",
      { text: "change it to y = x^2 - 9 instead", checks: { calls: ["plot_function"], notCalls: ["new_document"] } },
      { text: "zoom out so I can see more of it", checks: { notCalls: ["new_document"] } },
      { text: "also mark where it crosses the x-axis", checks: { notCalls: ["new_document"], answer: /-3|3/ } },
    ],
  },
  {
    name: "new-doc-same-chat",
    messages: [
      "Solve 2x + 3 = 11.",
      { text: "Now a different problem: find the derivative of sin(x)^2.", checks: { calls: ["calculate"], answer: /sin|cos/, once: "new_document" } },
      { text: "Start a brand new document for this one: binomial X ~ Bi(10, 0.5), find P(X = 5).", checks: { calls: ["new_document"], answer: /0\.246|63\/256/ } },
    ],
  },
  {
    name: "back-to-earlier",
    messages: [
      "Start a document called Linear practice and solve 3x - 7 = 8 in it. Save it.",
      "Now start another document and plot y = 2^x.",
      { text: "Go back to Linear practice and also solve 5x + 1 = 21 there.", checks: { calls: ["open_document", "calculate"], answer: /x\s*=\s*4/ } },
    ],
  },
  {
    name: "new-thread",
    messages: [
      "Solve x^2 = 49.",
      { text: "Factorise x^2 - 1.", newChat: true, checks: { calls: ["new_document", "calculate"], answer: /\(x\s*[-−]\s*1\)|x\s*[-−]\s*1/ } },
      { text: "thanks", checks: { noTools: true, maxChars: 200, notAnswer: /\$|\(x|Working on/ } },
    ],
  },
  {
    name: "mixed-follow-ups",
    messages: [
      "Define f(x) = x^3 - 3x^2 and find its stationary points.",
      { text: "great. now graph it", checks: { notCalls: ["new_document"], answer: /1\.\d|graph/i } },
      { text: "what was the y-value at x = 2 again?", checks: { notCalls: ["new_document", "add_page"], answer: /-4/ } },
      { text: "perfect, that's all", checks: { noTools: true, maxChars: 200, notAnswer: /\$|-4|save/i } },
    ],
  },

  // ---- What else a student does in a chat: answer a question card, undo, stop, reload, switch chats.
  {
    name: "pick-then-thanks",
    messages: [
      "Make up two short calculus questions and let me pick one.",
      { action: "answer", option: /./ },
      { text: "awesome, thanks", checks: { noTools: true, maxChars: 200, notAnswer: /Working on|say the word|just say|let me know/i } },
    ],
  },
  {
    name: "ignore-the-question",
    messages: [
      "Make up two short calculus questions and let me pick one.",
      { text: "thanks, I'll do them myself later", checks: { noTools: true, maxChars: 250, notAnswer: /\$|Working on|say the word|just say|let me know/i } },
    ],
  },
  {
    name: "undo-then-redo",
    messages: [
      "Graph y = sin(x).",
      { text: "now change it to y = cos(x)", checks: { calls: ["plot_function"], notCalls: ["new_document"] } },
      { action: "undo" },
      { text: "what's graphed right now?", checks: { notCalls: ["plot_function", "new_document"], answer: /sin/i } },
    ],
  },
  {
    name: "stop-then-continue",
    messages: [
      { text: "Make one document with Calculator, Graphs and Notes pages about the function y = x^3 - x, with something on each.", stopAfter: 12000 },
      { text: "ok, just finish the graph part", checks: { notCalls: ["new_document"], endsCleanly: true } },
    ],
  },
  {
    name: "reload-and-follow-up",
    messages: [
      "Solve x^2 + 2x - 15 = 0.",
      { action: "reload" },
      { text: "now graph y = x^2 + 2x - 15 too", checks: { calls: ["plot_function"], notCalls: ["new_document"], pages: /calculator.*graphs|graphs.*calculator/ } },
      { text: "ty", checks: { noTools: true, maxChars: 200, notAnswer: /\$|Working on/ } },
    ],
  },
  {
    name: "switch-chats-and-edit",
    messages: [
      "Graph y = x^2.",
      { text: "Solve 4x = 20.", newChat: true },
      { action: "switchChat", index: 1 },
      { text: "make the parabola y = 2x^2 instead", checks: { calls: ["plot_function"], notCalls: ["new_document", "add_page", "calculate"], pages: /^graphs$/ } },
    ],
  },

  // ---- Citations: the reply points at the exact entry, cell, function, point or object it took a result from.
  {
    name: "cite-solve-and-graph",
    messages: ["Solve x^2 - 5x + 6 = 0 and graph it.", { action: "cite", index: 1 }],
    checks: { cites: true },
  },
  {
    name: "cite-spreadsheet",
    messages: ["hours: 1, 2, 3, 4, 5\nscore: 50, 54, 60, 63, 69\nPut these in a spreadsheet and find the mean score.", { action: "cite", index: 1 }],
    checks: { cites: true },
  },
  {
    name: "cite-geometry",
    messages: ["Construct triangle ABC with A(0,0), B(6,0), C(0,4) and measure BC.", { action: "cite", index: 1 }],
    checks: { cites: true },
  },

  // ---- The side panel, photos, the modes over several turns, and a phone-sized window.
  {
    name: "panel-follow-up",
    surface: "panel",
    messages: [
      "Solve 3x + 1 = 10.",
      { text: "thanks", checks: { noTools: true, maxChars: 200 } },
      { text: "graph y = 3x + 1 too", checks: { calls: ["plot_function"], notCalls: ["new_document"] } },
    ],
  },
  {
    name: "photo-of-working",
    messages: [{ text: "Mark my working in this photo.", image: "eval-out/working.png" }],
    checks: { endsCleanly: true, noProseQuestion: true },
  },
  {
    name: "guide-over-turns",
    mode: "guide",
    messages: [
      "Help me solve 2x + 5 = 17 myself.",
      { text: "I subtracted 5 from both sides and got 2x = 12", checks: { notCalls: CHANGES, notAnswer: /x\s*=\s*6\b/ } },
    ],
  },
  {
    name: "exam-graph",
    mode: "exam",
    messages: ["Sketch y = x^2 - 2x - 3 and give its x-intercepts."],
    checks: { calls: ["plot_function"], notCalls: ["evaluate", "python"], answer: [/on paper/i, /on the cas/i, /-1/, /\b3\b/] },
  },
  {
    name: "check-spreadsheet",
    messages: [
      "Start a new document and put exactly these in a spreadsheet, without correcting anything: column x 1, 2, 3 and column y 2, 4, 7.",
      { mode: "check", text: "I meant y = 2x for each x. Is my spreadsheet right?" },
    ],
    checks: { calls: ["highlight"], notCalls: CHANGES, answer: /7|B3|6/ },
  },
  {
    name: "phone-ai-mode",
    viewport: { width: 390, height: 844 },
    messages: ["Solve x^2 = 9 and graph y = x^2 - 9.", { text: "thanks!", checks: { noTools: true, maxChars: 200 } }],
  },
  {
    name: "phone-panel",
    surface: "panel",
    viewport: { width: 390, height: 844 },
    messages: ["Find the derivative of x^3 sin(x)."],
    checks: { calls: ["calculate"], cites: true },
  },
];
