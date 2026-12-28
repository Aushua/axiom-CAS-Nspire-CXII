# Axiom changelog

<!--
  What's new reads this file from the release branch (features/cas/screen/changelog.ts), so a
  release's notes are right as soon as it's tagged. The newest release goes first.

  - A release is one `## ` heading:  ## [v0.4.0](compare link) — 2026-12-01
    The version is linked to the changes since the release before it; the date
    after the dash is the day it shipped.
  - "Uncommitted" is the next release's notes: what changed, where it lives (menu
    path, key, file or app) and what it replaced, technical rather than
    promotional. A dev build's What's new opens on them; a release build never
    shows them, and a release rewrites them for the student.
  - A release's pictures live in a folder of its own, assets/changelog/v<version>/: its hero
    is hero.png, and any other picture its notes show sits beside it. The draft's go in the
    next version's folder (assets/changelog/v0.5.0/), renamed at release if the number
    changes. A relative path is read from the repo on the release branch.
  - The first image in a release, alone on its line before its first `### `, is the hero
    above its title: ![what it shows, tile by tile](assets/changelog/v0.4.0/hero.png)
  - Any other picture alone on its line opens full size on a click: one is a figure with
    its caption under it, several on a line (or on lines in a row) are a gallery, with
    arrows through them when one is open. A title in quotes is the caption:
      ![Paper, with its tabs out](assets/changelog/v0.5.0/paper.webp "Paper")
    Under a list item (indented) or at the end of its text, a picture belongs to that
    item: in a section drawn as cards it sits across the top of the card, which then
    takes the whole row. A picture in the middle of a sentence stays where it is.
  - Everything else is ordinary GitHub markdown: headings, lists, tables, code,
    quotes, task lists.
  - An add-on is an ordinary markdown link to `#addon:<id>` — `[Lessons](#addon:lessons)`
    draws its name with a preview on hover, and either the name or the preview
    opens its listing in Add-ons.
  - Something live is one line of its own (features/cas/screen/changelog-embeds.tsx):
      :::keys Ctrl+Shift+↓      the keys as keycaps
      :::release v0.3.0         turns to that release's notes
      :::file src/main.tsx      a file in the repo's release branch, opened on GitHub
      :::board 12               under a note that answers a post on the feedback board:
                                "Asked for on the board", opening that post
    Outside a list (an embed ends the list it interrupts). A `- [x] …` task line
    is drawn with beUI's checkbox and reads as a record, not a to-do.
-->

## Uncommitted

### Added

- **Undo and redo on Lists & Spreadsheet and Data & Statistics pages** (Ctrl+Z, Ctrl+Y, doc ▸ Edit). A cell, a paste, a Fill, a Sort, a name, a formula, a row or column, a colour or a width goes back in one step, and the problem's lists go back with it, so the Calculator and plots see the old values again. On a plot, each change to its setup is a step, and so is one drag of a point (its value returns to the list), the movable line or a text. While you're typing in a cell, Ctrl+Z takes back the typing. Before, undo did nothing on these pages.

:::board 8

- **Automatic backup to a folder** (Settings ▸ Backup, Chrome and Edge on a computer): pick a folder and Axiom keeps a copy of every saved document and the Scratchpad there, in the same folders, a few seconds after each save. It never deletes anything in the folder or replaces a file it didn't write, and deleted or renamed documents keep their old copies. Drop the files, or a zip of the folder, onto Axiom to restore them. If the browser needs permission again, or the folder is missing or full, Settings says so and one notice offers the fix. Also in the command palette as "Back up to a folder".

:::board 11

- **A reminder to back up**, at most every two weeks, when there's work that isn't in a backup and no backup folder is set. Turn it off in Settings ▸ Backup.
- **The rest of a Graphs page goes to `.tns`:** doc ▸ File ▸ Download .tns and Save now write sequences (u1 …), differential equations (d1 …), custom sequence plots, what's drawn on the graph (in graph units, still following its parents: measurements, transfers, points on curves, conditions and stored values too), and 3D Graphing's z= and parametric surfaces with their look, ranges, box, axes and view. Opening a `.tns` reads them all back. They used to be left out.

:::board 10

- **Geometry pages keep more in a `.tns`:** Coordinates and Equations, sliders, Measurement Transfer, points on arcs, conics and loci, directed angles and Set Conditions are written as the handheld's own objects and read back, so they follow what they're built on there. Before, coordinates and sliders were left out, and the rest was written where it stood or without its condition.
- **[Practice](#addon:practice): five more topics.** Trigonometry, Logarithms, Probability, Statistics and Matrices join the first five. Answers are marked the same in any Angle Mode and whatever is stored in your variables, and matrices are typed as `[1,2;3,4]`.

:::board 12

- **Analyze Graph's results go to `.tns` and come back:** zeros, minimums, maximums, inflections, intersections, integrals, bounded areas, dy/dx and everything Analyze Conics marks. The handheld keeps working them out as the graph changes. They used to be left out. Marks follow their graph when it's edited or a slider moves it, hide while there's nothing to show, and stay through a zoom. Analyze Graph ▸ dy/dx now leaves its point and slope on the graph.
- **`u1(5)` in the Calculator** gives the term of a sequence graphed in the same problem, and works inside other maths: `seq(u1(k),k,1,4)`, `solve(u1(n)=4,n)`. A recursive sequence answers past its plotted range, and says "Invalid use of sequence" at an n it has no term for.
- **`[1,2;3,4]` is a matrix** wherever maths is typed, the same as `[[1,2][3,4]]`. Rows of different lengths and empty entries are a Syntax error, as on the handheld.
- **A custom sequence plot has its label,** `p1:(u1(n),u2(n))`, beside its first point in its own colour. The ctrl menu on it, or on a sequence's label, has Hide, Delete, Pin and Color.
- **Display Digits has Auto** (Graphs & Geometry Settings), first in the list as on the handheld: the page shows as many digits as the document does.
- **Practice: Review.** A question you get wrong, or whose answer you look up, waits in Review until you answer it right without looking. The button shows how many are waiting, and they stay in this browser (the `practiceReview` pref, at most 50).
- **More of the handheld's Catalog.** The Calculator takes `nand`, `nor`, `⇒`, `⇔`, `getType`, `nDeriv`, `sumSeq`, `format`, `ifFn`, `exp▶list`, `centralDiff`, `avgRC`, `rk23`, `invBinom` and about 70 more, each with its Catalog entry.
- **Conditions in variables and functions.** `x=1 and y=2→w`, `solve(…)→s` and `[solve(x=1,x),2]→m` keep the condition, and `x+y|w` uses it whatever x holds later. `Define f(x)=x=2` and `Define f(x)=x≥2` work too, and all of them go into `.tns`.
- **`sign(0)` is ±1,** and ± can be copied and worked with.
- **`.+ .− .* ./ .^` work element by element** on lists and matrices (Matrix & Vector ▸ Element Operations). The menu used to insert a Syntax error.
- **Esc or On stops a long calculation or program.** After a moment the screen says "Working. Esc stops it". Before, nothing stopped one, and Esc left the document.
- **Disp in a function.** A Func's Disp lines show above its answer.
- **A function giving a list is a family of graphs.** `f1(x)={1,2,3}·x`, or `a·x` with `a:=[1,2,3]`, draws a graph for each number, up to 16, named f1_1, f1_2, f1_3. Each has its own label, trace, Analyze Graph and marks, and follows the list as it changes. It drew nothing before.
- **Pictures on Graphs and Geometry pages** (doc ▸ Insert ▸ Image; Actions ▸ Select ▸ Image moves one). They go to `.tns` and come back, JPEGs and the ones on Data & Statistics pages included.
- **Lists worked out from others can be plotted** in Data & Statistics: `seq(n,n,1,5)`, `ys:=xs*2`, `mat▶list(…)`, not only one typed out in braces.
- **Set Conditions colours what it's set on** (Actions ▸ Set Conditions, or the ctrl menu's Conditions): Line Color and Fill Color take an expression whose number picks the colour, and Colors… shows the 15 numbers. It works on functions, relations, parametric and polar curves, sequences, drawings, texts, labels and 3D graphs, and goes to `.tns`. Hiding something that has a Show When offers its conditions instead.
- **An image has its own points.** The image of a polygon, segment, ray, vector or circle comes with its vertices, ends or centre, named A′, B′ after the ones that have names.
- **Undo and redo for what's drawn on a Graphs page,** for its marks and pictures, and for a change between Graphing and Plane Geometry.
- **[Teacher Kit](#addon:teacher): Angles in Radians or Degrees** on a question that uses angles. Answers are marked in that unit whatever the document's Angle Mode. Older quiz links and answer codes still work.

### Changed

- **Paste in the spreadsheet's menus reads your computer's clipboard** (ctrl menu ▸ Paste, doc ▸ Edit ▸ Paste). A column or block copied from Excel fills one cell per value, as Ctrl+V does. If the browser refuses, it pastes the cells last copied in Axiom, or tells you to use Ctrl+V. It's no longer greyed before something is copied.

:::board 9

- **Practice's topics are a dropdown** beside Review, in place of the row of tabs, and your streak and totals sit under the question. It says what to change when an answer isn't in the form asked for, and takes only an answer, not a command such as `solve(`.
- **Geometry: Directed Angle reads 0° to 360° anticlockwise,** as the handheld does (315°, not −45°), and its arc is drawn past 180°.
- **3D Graphing's eye distance** (Range/Zoom ▸ Range Settings) now changes the size of the picture, and Shrink and Magnify Box change it, as on the handheld.
- **Analyze Conics answers as the handheld does** (Graphs ▸ Analyze Graph ▸ Analyze Conics): exact answers such as (√(7),0), roots of roots for a tilted conic, an ellipse's two vertices rather than four, axes, directrices and asymptotes with their equations, the latus rectum as a chord with its length, and a circle's radius drawn. In Approximate mode they use the page's Display Digits. Eccentricity and Radius go where you click, or where the arrows and Enter put them. Labels keep clear of each other; where there's no room, a repeated length and then the oldest labels are left out, and pointing at a mark shows its label. A feature that isn't there, such as a circle's asymptotes, gives a short notice instead of an error.
- **3D Graphing takes the functions the handheld takes.** `max(`, `min(`, `sum(`, `mod(`, `when(`, `approx(`, `and`, `or`, `not`, lists, matrices and `Func` blocks are a Syntax error, as is a condition (`z1(x,y)=… | …`), typed or inside a function of your own; the entry stays to be put right. `true` and `false` are taken but nothing is drawn, and the page says why. Show When is worked out once for the whole surface, and a colour condition follows its variables. A saved document that has one still opens, and says beside it why it isn't drawn.
- **3D Graphing's surfaces** have the handheld's default colours and light, and Perspective View is as strong as the handheld's. Surfaces you've coloured keep their colours.
- **A right angle is marked with an arc,** as on the handheld, instead of a square, on Geometry and Graphs pages.
- **Automatically label points** names only the points drawn after it's turned on, from the first free letter, as on the handheld. Midpoint and the transformations no longer name points while it's off.
- **Geometry Angle on Auto follows the document's angle.** On a Radian page set to Auto, a stored angle is stored in radians, so a result that uses it can change.
- **New graphs take the handheld's colours,** each by its own number: blue, red, black, purple, green, orange, brown, then round again. f3 and u3 are black, and r1 or a first relation is blue whatever else is on the page. Attributes has Brown. Pages you've already saved keep their colours.
- **A comma between a matrix's rows,** as in `[[1,2],[3,4]]`, is a Syntax error, as on the handheld. Type `[1,2;3,4]` or `[[1,2][3,4]]`. Practice and Teacher Kit still accept it in an answer.
- **A sequence starts at n=0 or later,** as on the handheld. A document saved with an earlier start still opens and draws.
- **Answers are written as the handheld writes them** in many more places. A decimal only makes decimals of the numbers it's worked out with (`2x+0.5` keeps its 2), quotients and derivatives keep their brackets (`d(x^2·(x+1)^3,x)` is x·(x+1)²·(5·x+2)), sin, cos and tan of one angle come together (`tan(x)·cos(x)` is sin(x)), and `∫(1/tan(x),x)` is ln(|sin(x)|).
- **Conditions are joined and solved:** `x>1 and x<5` is 1<x<5, `not (x=1 and y=2)` is x≠1 or y≠2, and `2*x=4 and x>0` is x=2.
- **`true` and `false` have no value in a calculation.** `true*3` is an error, and `f1(x)=true*x` is accepted but not drawn, with a message saying why, as is any other graph with one in it.
- **`completeSquare` with a decimal** leaves an expression as it is, and completes an equation, as on the handheld.
- **Refused as on the handheld:** a store inside another expression; a value stored over a graphed `f1` or `u1`, a function or a program; DelVar, Text, Request and stores outside its own variables in a function; and, as you type them, `i` or `π` as a variable and a list's item after `|`. Saved documents still open and work, but a program with `i` as a variable needs it renamed before it's stored again.
- **Plane Geometry has its own drawings** (Graphs ▸ View), as on the handheld: it shows only what was drawn there, in cm and the Geometry Angle, and Graphing shows them in grey behind the graph's. Stored measurements keep their variables in both views. Documents saved in Plane Geometry open looking the same.
- **Transformations take the centre, mirror or vector first,** then the object, as the handheld does. When only one pick can be the object, any order works.
- **Fills are opaque** and go under the axes and curves, and inequality regions are half their colour, as on the handheld.
- **Names and measurements go where the handheld puts them:** a point's name below and to the right of it, or in the nearest clear place, and a new measurement to the right of the click. A measurement follows its figure.
- **Show When hides a graph only when it's false.** A condition in x, or on a variable with no value, leaves the graph drawn.
- **Saving to the handheld asks before replacing a document that changed there.** Save, Browse ▸ Send to Handheld, the Handheld dialog and Handheld Extended all check the handheld's copy first. Paste gives a copy a free name, and Tools ▸ Put one back sends only what's missing or different.

### Fixed

- **Lists & Spreadsheet: pasting several lines fills one cell each.** Ctrl+V with a column copied from Excel, Google Sheets, Numbers or a web page now fills the column downwards from the selected cell, and tab-separated values fill across the row, as TI's software does. Before, `onPaste` in `cas-app.tsx` ran the text through `fromPaste`, which turned the line breaks into spaces, so the whole column went into one cell. `clipboardGrid` in `lists/sheet.ts` now cuts the text into rows and cells, and the paste key carries them (`grid`). Pasting into a cell you're editing still keeps the text in that cell.

:::board 7

- **Custom sequence plots** (Graph Entry/Edit ▸ Sequence ▸ Custom) draw dots from n=1 to 99 whatever their sequences' own ranges, not joined, as the handheld does.
- **Geometry: a stored measurement has its variable as soon as a document opens,** so conditions, Calculate results and other pages that use it are right. Before, reading the page's variables kept the engine busy without end (`cas-app.tsx`).
- **Geometry: a point put on a hyperbola's second branch stays on it.**
- **`.tns`: sliders and stored values move your graphs on the handheld.** A graph Axiom wrote was drawn once there and never followed its slider again. Every kind of graph now does, and keeps its colour.
- **Drawings on a Graphs page are in the graph's own units,** as on the handheld. They follow both axes, so when the x and y scales differ a circle is drawn as an ellipse, and points, labels and clicks land where the curves do. Lengths read in u and areas in u², not cm, and angles in the page's Graphing Angle, gradians too. A stored measurement keeps its variable up to date, and rotating by a measured angle turns in the angle the page measures in, on Geometry pages too.
- **Working with drawings on a graph:** dragging the background and the wheel work with something drawn, right-click or ctrl then menu on a drawing opens its own menu, a polygon can be picked by its side, and drawings follow the page's Display Digits. Parabolas are drawn smoothly.
- **A Graphs page with its own Graphing Angle** is drawn, traced and analysed in it, 3D graphs included. Its split-screen table stays in the document's angle, as on the handheld.
- **A document saved or shared while tracing a graph** opens with its curves, its table and the traced point's values. Before, its first page could open with no curves and the trace said "undef".
- **A function with ° or ∠ in it** gives the right values wherever it's used: on a graph, in its table and in the Calculator, also after the angle setting changes. A table that's open follows a change of the document's angle straight away. So does a function with a derivative, an integral or a limit in it.
- **Display Digits on Fix** (or Auto in a document on Fix): a graph's traces, points and Analyze Graph results show that many decimal places, and a number too small for them goes to scientific form, on Geometry pages too. Float on its own shows 6 digits. Very large and small numbers show the digits you've set, as in 1.111E+7, a graph's label rounds its numbers, and the ends of the axes read −20.48 or 1E+8.
- **`.tns`: a page in Plane Geometry is written as that view,** with what's on its graph and on its plane. It used to be written as Graphing when something was graphed.
- **Sine, cosine and tangent equations give every solution.** `solve(sin(x)=0.3,x)` and `zeros(sin(x),x)` gave those of one period only, and `solve(sin(x)=-1,x)|x>0` now says which n count: x=2·n1·π−π/2 and n1≥1.
- **`fMin` and `fMax` of a function that repeats** give every place: `fMin(sin(x),x)` is x=(4·n1−1)·π/2, and `fMin(a·sin(x),x)` gives its places for a>0 and for a<0. They gave one place, or nothing that could be shown. `fMin(sin(x),x,0,2π)`, limits with `|` and Degree mode are right too. Where a wave's peaks keep growing, as in `fMax(x·sin(x),x)`, they say there's no maximum and suggest limits instead of giving a place that isn't one.
- **Lists and matrices work out each value on its own,** so a `solve` in one keeps its equation: `[solve(x=1,x),2]` is `[x=1,2]`.
- **A function can take an expression as text:** with `Define h(s,x)=expr(s)`, `h("x^2",3)` is 9, and with `expr(s&"+1")`, `h("x",3)` is 4.
- **`completeSquare` and `isPrime` of a list, `round` to a list of digits and the log of a row matrix** are refused, instead of showing the engine's own text or a wrong answer.
- **`nCr`, `nPr`, `gcd` and the distributions work through a list,** as in `nCr({4,5},2)`. They showed the engine's own text or a wrong answer.
- **`expr` reads its string as if you'd typed it,** matrices and lists included, and `string` writes a matrix as it's shown.
- **A matrix can hold `1=1`,** which shows as true, and refuses a list or another matrix in a cell.
- **`Define` of a Func that uses `det`, `mean` or `dotP`** no longer says it's invalid when it isn't.
- **`.tns`: a graph's label comes with it,** for relations, parametric and polar curves too, and one hidden on its own stays hidden with its graph still showing.
- **A graph that uses your own variable is right whatever the variable is called.** In a differential equation, one named `k`, `m`, `x0` or `k1` was read as the solver's own, and the curve was wrong. Sequences, polar curves, `LU`, `countIf` and `seqGen` had the same fault.
- **A sequence can use another sequence,** as in u2(n)=u1(n−1)+u2(n−1), in any order. It used to draw nothing.
- **`.tns`: relations such as `x+2y=4` and `x²+y=4`** draw correctly on the handheld. They came out as y=4.
- **Geometry: loci stay smooth to drag,** several on a page or one built on another, however deep. Several on one page used to freeze Axiom. A point on a locus keeps its driver's place as the figure moves, as on the handheld.
- **Opening a `.tns`: a Geometry page's analytic window.** What's in it reads in the window's own units instead of cm, goes back out unchanged and hides with the window, and the figures behind it are greyed. Angle labels, coordinates and equations appear where they were placed, and an angle's label can be dragged. Zoom – Square makes the window square, keeping its x range.
- **Opening a `.tns`: differential equations.** Several initial conditions give each equation its own starting value. Editing the page no longer loses the handheld's extra initial conditions, direction field, custom axes or error tolerance, and Axiom says when a file holds parts it can't show.
- **Opening a `.tns`: a graph with its axes hidden** opens as a graph, not as a Plane Geometry page in cm.
- **Geometry pages keep their axes, images of loci and Graphs & Geometry Settings in a `.tns`,** and a tangent to a reflected or rotated circle still follows its point there.
- **Reopening a `.tns` Axiom made:** measurement transfers, tangents, compasses and images of loci come back as they were, without extra hidden objects. Files downloaded before this version still show them.
- **Handheld Extended ▸ Sync sends your document as it is now and opens the copy it brings back.** Before, it sent the file you first opened, and a newer copy still opened as the old one. A document changed on both sides is never replaced, even when the date and size don't show the change, and one open in Axiom has to be closed first. What was just sent reads as the same on both, and a document deleted on the handheld says so and isn't ticked to go back. Opening a document from the handheld again keeps changes you haven't sent.
- **Teacher Kit: a student's answer can't change your calculator.** Collect marks only answers that work out a value. One that stores something, runs a command or is too big to work out is left for you to read. The same equation or inequality written back is now marked right.
- **Settings, Profiles and Browse add-ons can be reached at every width in every theme.** Paper, Graphite and Dock had no way to Settings on a narrower window. With many add-ons installed, their icons scroll in the header instead of widening the page. On a phone held sideways, an add-on opens beside the calculator's screen instead of as a sliver at the bottom.
- **Faded text is easier to read** in the Assistant, Read Aloud, What's new and the other panels, in every theme. In Paper, hints, marks, links and errors are drawn in deep shades, lines and hovers show on the cream, and so do the keypad's small labels.
- **The Assistant** reads lengths and angles in the page's own units and settings, `look_at_screen` lists what's drawn on a graph, and a plot it sets up is taken back with one Ctrl+Z.
- **`.tns`: a point on a perpendicular, parallel, bisector or tangent stays where it was on the handheld,** and a stored measurement takes its variable with it.
- **Back Up Everything** keeps both documents when two would have the same name in the zip, and says when it's done.
- **Adding several files at once:** one that can't be read no longer keeps the rest out, whether they're dropped, uploaded or in a zip. Axiom adds the others and names the one it couldn't read.
- **Add-on panels:** fraction bars and root signs show (they were black on black), Escape closes an open dropdown rather than the panel, and on a phone a dropdown no longer opens where it can't be reached.
- **Practice:** typing `x:=5` as an answer no longer changes your x.
- **Typing fast is safe.** What you type while the calculator is working waits its turn, so `x:=5` Enter `x+y` Enter is two entries. Lines could join (`x:=6` then `7` became `x:=67`), Notes boxes could run together, and on Graphs, Lists & Spreadsheet and Geometry pages a key just as an answer arrived could undo a graph, a cell's value or a slider's.
- **nSolve and solve give the same answer every time.** `nSolve(-x^3+8x^2+4x+2=0,x=0)` found its root only on some tries. A place where ℯ^x or 2^x is merely tiny is no longer given as a root.
- **Edit Expression in a graph's split-screen table** changes the graph's label too.
- **`solve` never shows a solution that breaks its own condition,** and equations joined by `or` are each checked against it.
- **Values after a `|` that rest on each other or come with a limit:** `x|x=1 and x>0` is 1, and `x+y|x=y and y=2` is 4.
- **`when(x=1,2,3)+1` keeps both pieces** instead of answering 4, and a function that solves gives x=−2 or x=2, not a list.
- **Integrals to ∞ or past a pole** are ∞, −∞ or undef: `∫(1/x^2,x,-1,∞)` was −1, and `∫(0.5*x,x,1,∞)` was a list of two numbers.
- **Piecewise functions** work at a point and in limits, sums, derivatives and integrals, so the median of a density typed in place can be solved for. The last value names where it holds: 0,x<0 or x>4.
- **Binomial, geometric and Poisson probabilities** are 0 for what can't happen (`binomPdf(2,0.9,8)` was undef), and a domain error for impossible parameters.
- **Real mode refuses every answer that isn't real,** such as `√(1-√(2))`, and limits at −∞ go through ln and √.
- **`factor(x^4-1.)`** lost a factor and gave another in its place; `factor` splits over decimals in Approximate mode.
- **`solve` for a letter gives its conditions:** `solve(y=(x-0.5)^2+3,x)` comes with y≥3.
- **`nDerivative` is exact,** `Σ` with no closed form stays as typed, and `eigVc` gives unit-length decimals.
- **`.tns`: programs, functions, Notes and history with ʳ, ᵍ, seconds, ² or ⁻¹** open on the handheld.
- **`shift` moved whole numbers the wrong way** (`shift(41,3)` is 328) and filled lists with 0 instead of undef. `rotate` works in 64 bits.
- **`cPolyRoots`** lost the complex roots of a polynomial typed with a decimal.
- **`isPrime(x)`, `log(x)` and similar** stay as typed while x has no value.
- **Greek and accented names** collect like any other: `2ω+3ω` is 5·ω.
- **`angle` and ▶Polar are exact in degrees,** `sinh(ln(3))` is 4/3, and solutions in Approximate are decimals.
- **Recall Definition and `.tns` keep a function as it was typed,** `x*k|k=2` and `approx(` included, and a matrix of one row goes into a `.tns` as a matrix.
- **A derivative or integral inside a sequence or a differential equation** uses the document's angle.
- **A function with `i` in it** answers in Real mode, and `cSolve` given a number inside a function tests it.
- **`.tns`: labels, measurements, equations and an angle's words keep their places,** on Graphs pages too, and a figure turned by a number on the page opens turned in the page's own angle.
- **`.tns`: Data & Statistics plots of lists from the Calculator, Notes or a program** keep their axes on the handheld, as do a list on the y-axis, numbers split by categories and a bar chart. A list such as `{1,2.5}*1.5` is no longer left out.
- **`.tns`: two plots no longer freeze the handheld:** a dot chart of categories, and a histogram split by categories.
- **An Analyze Graph result wider than the page** is written small enough to read whole.
- **A parametric or polar curve entered again** keeps its colour.
- **Documents linked to the handheld stay linked** when you rename or move them, or a folder they're in, from Axiom. Delete one there and your copy stays.
- **Escape at Save As keeps your document open.** New, Open and Close went on as if it had been saved.
- **Dialogs and the keyboard.** Tab stays inside Settings, Add-ons, What's new and Handheld, and closing one puts you back on the button that opened it. A dialog's OK works when the keys are on another button.
- **Handheld Extended:** Space pauses the projected screen without leaving full screen, and the look inside keeps its buttons in view in a short window.

### Good to know

- **Some things still can't go to `.tns`,** and Axiom names them when you save. The handheld can't hold a recursive sequence starting before n=0 (or a custom plot of one), a differential equation that doesn't start at the first one's x₀ or is past the eighth, a second Graphs page's different equations, or coordinates on a Geometry figure with angles unless its Graphing Angle and Geometry Angle are the same. It has one set of Graphs & Geometry Settings for a whole document, so pages that differ are named. A 3D graph with a condition is in the file, but the handheld can't draw it.
- **Circle arcs in a window that isn't square** are drawn past or short of their ends on the handheld, and a parabola with a slanting directrix is drawn turned. Downloading a `.tns` says so; Zoom – Square, here or there, puts it right.
- **The folder backup** needs a browser that can write to a folder you pick. Elsewhere, Settings ▸ Backup downloads the zip.

### Under the hood

- Engine: a function's typed definition is kept beside it as `src_<name>_` (`engine/eval-source.ts`), and conditions are `engine/conditions.ts`, `eval-conditions.ts` and `eval-given.ts`. The Catalog's additions are `engine/catalog-functions.ts` and `eval-catalog.ts`. How an answer is written has files of its own (`mixed.ts`, `phase.ts`, `trig.ts`, `eval-quotient.ts`, `eval-derivative.ts`, `eval-integral.ts`).
- `scripts/check-cas-correctness.mjs` loads the calculator through Vite, and `npm test` runs a short version of it.
- Handheld: `link/seen.ts` remembers what the handheld's file was when both sides last matched, and every write there reads the file back first.
- Undo: `state/undo.ts` records a sheet's and a plot's steps, and `settleUndo` in `cas-app.tsx` brings the engine's variables back in step. Spreadsheet recalculation and variable-following (`recalcLists`, `followLists`) share one queue, and an out-of-date run no longer writes over newer cells.
- Backup: `files/backup-plan.ts`, `files/backup-folder.ts`, `files/backup.ts` and `screen/backup-settings.tsx`; Back Up Everything shares the first. PRIVACY.md and /privacy cover the folder.
- `.tns`: `tns/geographer-write.ts` writes sequences, custom plots and the problem's system of differential equations, `tns/graph3d.ts` writes and reads 3D Graphing, `tns/marks.ts` what Analyze Graph, Conics and dy/dx marked, and `tns/geometry-write.ts` a Geometry page and what's drawn on a graph; `tns/geographer.ts` reads them. Hidden objects an export adds are in `HELPER_COLOUR`, and `withoutHelpers` folds them back.
- Geometry: `resolve()` in `geometry/model.ts` works a locus out from only what its traced point depends on. `graphAngleOf` and `geoAngleOf` are the only places a page's angle is worked out, and `CasEngine.giacIn(angle)` runs commands in it.
- Graphs: `graphs/surd.ts` holds exact square-root arithmetic for `graphs/conics.ts`, and `refused3d` in `graphs/view3d.ts` says what a 3D graph can't use.
- `engine/eval-families.ts` (every solution of a trig equation), `engine/eval-extremum.ts` (`fMin` and `fMax`) and `engine/eval-parts.ts` (`expr`, `string`, functions over a list) are new. `scripts/check-cas-correctness.mjs` runs as it is again, expects what the handheld answers for a stored variable, and checks `fMin` and `fMax` of repeating functions.
- The first-visit keypad chooser (`screen/keypad-choice.tsx`) is valid markup.
- Practice: marking is in `practice/mark.ts`, and `AXIOM_BENCH=1 npx vitest run features/cas/addons/practice/mark` checks it on the real engine.

## [v0.5.0](https://github.com/notnooob/axiom/compare/v0.4.1...v0.5.0) — 2026-12-13

![Axiom 0.5: units of measure converted in the Calculator; Math Actions in the ctrl menu; a saddle in 3D Graphing; a Graphs page traced to its maximum and a Geometry construction, both of which now save to .tns; Notes maths boxes drawn in 2D; and the compact keypad on a phone, round the words Axiom 0.5, closer to the handheld](assets/changelog/v0.5.0/hero.png)

We're excited to bring you Axiom 0.5, our closest step yet to the real handheld. The Calculator now knows units of measure and every Document Setting, Math Actions works your expressions out from the ctrl menu, 3D Graphing is fully built, and every app's menus and dialogs match the TI-Nspire's. Graphs, Geometry and Data & Statistics pages now save to .tns, so your work opens on a handheld the way you left it. And Axiom finally fits your phone. Here's what's new.

### Closer to the handheld

- **Units of measure:** Type a unit after a number (`9.8_m/_s^2`, `1_ft`) and the answer comes back in your document's unit system, using named units like newtons and joules where they fit. **▶** converts to the units you name (`60_mph▶_kph`), and **tmpCnv** converts temperatures. Every unit and constant the handheld has is here, in the Catalog's Units tab.
- **Math Actions:** Press ctrl+menu on an expression, an equation or a whole number, in the Calculator or in a Notes maths box. Axiom offers what fits: factor it, complete the square, find its roots or zeros, or solve it, exactly or numerically. Each action opens the handheld's dialog and writes the command for you, ready to run. An equation in x and y can also be graphed straight away.
- **Every Document Setting:** Fix 0–12 digits, Gradian, Scientific and Engineering notation, the Exact Arithmetic and Off CAS modes, cylindrical and spherical vectors, Hex and Binary, and US units. Each one works the way it does on the handheld.
- **Conversions:** ▶DMS, ▶DD, ▶Rad, ▶Grad, ▶Base2, ▶Base10 and ▶Base16 all work. You can type angles as `12°30'15"`, numbers as `0hFF` or `0b101`, and join strings with `&`.
- **Menus and dialogs like the handheld's:** The doc, My Documents and Python menus are laid out as the handheld's, with its icons. Items are greyed exactly where the handheld greys them. Dialogs put each label beside its box, so Window Settings fits without scrolling. ctrl+menu (or a right-click) opens a menu for whatever is under the pointer.
- **Answers in the handheld's own form:** Exact answers for complex square roots, simpler solve answers, bitwise `and`/`or`, and many more answers now come out the way the handheld writes them. Each was checked on a real CX II CAS.

### Graphs in 2D and 3D

- **3D Graphing, fully built:** Rotate, auto-rotate, every view, the box and axes, transparency and wireframes, sliders that reshape a surface, and z Trace. Parametric surfaces are new too.
- **Graph Trace stops where it matters:** Tracing a graph now stops at each zero, minimum, maximum and y-intercept, and names it.
- **The function table:** It opens and works as the handheld's, in Graphs and in Lists & Spreadsheet. Pick a function for each column, and set Independent or Dependent to Ask so you type the values yourself.
- **Pin, zoom and axes:** Pin a graph or text so it can't be dragged. Zoom In and Zoom Out ask for a centre. Axis ticks and window values read as the handheld's.

### Notes, Lists and Data

- **Notes maths in 2D:** Maths boxes show stacked fractions, roots and powers, with the input in blue and the answer in green, and you edit them like the Calculator's entry line. **Ctrl+/** starts a box.
- **Lists & Spreadsheet:** Store a cell as a variable with the var key, so it follows the variable everywhere in the problem. **Data Capture** records a variable as it changes. Whole columns and rows take a colour, and Sort and Generate Sequence have the handheld's dialogs.
- **Data & Statistics:** Split a histogram by category. Bins, windows, axes and category colours now match the handheld's.
- **Geometry:** A new page is the handheld's size, measurements show 4 digits, and the top bar shows the page's own angle.

### Your .tns files

- **Save Graphs, Geometry and Data & Statistics pages:** **doc ▸ File ▸ Download .tns** and **Share ▸ .tns file** now write these pages as the handheld's own. Graphs, sliders, constructions, plots and regressions open on a TI-Nspire and work there. If something can't be written yet, Axiom tells you what. Saving as .tns is no longer marked experimental.

:::board 4

- **The whole document goes with them:** Document Settings, page layouts, problem names, variables, Notes formatting and Program Editor programs. A file you open and save back no longer comes out garbled.
- **Opens far more of TI's files:** Templates, sliders, regressions, Notes formatting, spreadsheet formulas and colours, Python programs and libraries now come across when you open a TI file.

### On your phone

- **A keypad that fits:** On phones and portrait tablets, a compact keypad fits entirely under the screen. On your first visit you choose Compact or the handheld's Classic keypad, then ABC or QWERTY letters. You can change it later in Settings.
- **Your phone's own keyboard:** The ⌨ key brings up your device's keyboard to type straight into the calculator.
- **A lighter first visit:** Python now downloads only when you turn it on, which saves 13.5 MB for anyone who doesn't use it.

### Make it yours

- **Nine themes, re-laid out:** Each theme now places its controls and opens add-ons its own way. Paper pulls add-ons out like index tabs, Island gathers everything into one island at the top, and Deck opens an add-on where the keypad sits. Panels can dock on the left too.
  ![Paper: a white calculator on cream, its add-ons as index tabs on the device's edge](assets/changelog/v0.5.0/theme-paper.webp "Paper") ![Island: one island at the top that opens into every control](assets/changelog/v0.5.0/theme-island.webp "Island") ![Deck: the keypad under the screen, add-ons opening in its place](assets/changelog/v0.5.0/theme-deck.webp "Deck") ![Graphite: an activity bar down the left](assets/changelog/v0.5.0/theme-graphite.webp "Graphite")
- **A redrawn add-on store:** Every add-on has a new icon in its own colour, a banner and captioned screenshots.

### Also new

- **Report a bug:** It's at the foot of the page, and it opens the feedback board with a bug report started for you, including Axiom's version and your browser.
- **Source:** Opens Axiom's code on GitHub.

:::board 5

- **What's new, redesigned:** A timeline of releases, pictures that open full size, and notes linked to the board posts that asked for them.

:::board 6

- **The feedback board:** Tag a post as a bug report, a feature request or a general enquiry. Write in formatted text, drop in pictures, and edit or delete your own posts. Each post shows its history.
- **My Documents** lists an unsaved document first, and **ctrl doc** on the Home screen starts a new document.

### Fixed

- Exact mode turns stored decimals into fractions too, as the handheld does.
- Limits, taylor and series work in Degree and Gradian mode.
- A variable that holds a value no longer breaks solve and the other solvers.
- zeros and cZeros solve a system of equations. Thanks, Aushua.
- A new problem starts with no variables after you open a document. Thanks, Aushua.
- Recall Definition brings back what you typed, so the function still works.
- A bracket typed before existing maths closes after it, as on the handheld.
- Pressing − on an empty line subtracts from the last answer.
- `x≠2` and inequalities stay as you typed them, and `=` compares strings and lists.
- A Graphs function restricted with `|` is drawn only on its domain.
- A Graphs page opened from a file or a link draws its curves.
- Opening a document or moving between its pages no longer marks it unsaved.
- A Program Editor program saved as .tns keeps its name on the handheld.
- Teacher Kit marks every maths answer in a quiz, not just the first.
- Formula Sheets keeps capital letters, and shows derivatives as d/dx.
- What's new scrolls on a phone.

### Good to know

- **doc menu keys have moved** to match the handheld: doc 5 is now Page Layout, doc 7 is Settings & Status, and Problem is doc A. In Home ▸ Settings, Restore Factory Defaults is now 8.
- **Page Layouts 4–7** now use the handheld's numbers. Pages you grouped before open in the handheld's arrangement, and nothing is lost.
- **Some things can't go to .tns yet:** sequences, differential equations, 3D graphs and custom plots on Graphs pages, and coordinates and sliders on Geometry pages. Axiom names anything it left out when you save.
- **Python asks first:** If you've used Python before, Axiom asks you once to turn it on again.

### Under the hood

- The .tns code is split by card (`tns/geographer-write.ts`, `tns/geometry-write.ts`, `tns/datagrapher.ts`, `notes/tns.ts`, `tns/sym.ts`, `tns/ti-text.ts`). Pages you haven't touched are written back byte for byte (`rawCards`). Every change was checked both ways on a real CX II CAS. The "(experimental)" label is gone from doc ▸ File ▸ Download .tns and the Share panel's .tns file.
- Units are SI values times plain symbols, so Giac never sees a unit (`engine/units.ts`). Conversions are in `engine/eval-convert.ts`, and number styles in `engine/number-style.ts`.
- New pure models, each with tests: `graphs/view3d.ts`, `graphs/targets.ts`, `menus/math-actions.ts`, `menus/graphs-context.ts`, `table/fn-table.ts`, `notes/math-row.ts`.
- Pyodide is the `python` entry in `precache.json`. The app chunk is preloaded from the HTML, and `/assets/*` is cached as immutable.
- `release` is the production branch, and What's new reads from it. New tools: `scripts/probe-engine.ts`, the TI oracle (`scripts/oracle/`), `make-banners.mjs` and `make-addon-shots.mjs`; `scripts/make-release-hero.mjs` draws 0.5.0's hero from the running app, and `scripts/readme-shots.mjs` retakes the README's pictures for 0.5 (a phone beside the window, nine apps including 3D Graphing, units and Math Actions, and the Paper, Island, Deck and Graphite themes). e2e runs on Windows and without a `.env`.
- The feedback board gains an `events` table, post tags and `delete_post` for agents. Tiptap and dnd kit are used only by the board.

## [v0.4.1](https://github.com/notnooob/axiom/compare/v0.4.0...v0.4.1) — 2026-12-05

![Axiom 0.4.1: the feedback board's requests with their votes, a reply from Axiom in a discussion, a two-word name instead of an account, the Feedback link under the calculator, and the roadmap's Planned, In progress and Completed columns, round the words Axiom 0.4.1, the feedback board](assets/changelog/v0.4.1/hero.png)

Axiom 0.4.1 is a small update with a big ear: there's now a place to tell us what Axiom should do next. Suggest a feature, vote for the ones you want, and follow along as they're planned and built.

### Your say in what comes next

- **The feedback board:** **Feedback**, at the foot of the page beside Privacy, opens feedback.useaxiom.app in a new tab. Sum your idea up in a few words, add a description and screenshots if you like, and the board shows similar requests as you type, so a good idea gets another vote rather than a second post.
- **Vote and discuss:** Vote for the requests you want, and comment on and reply to them. The board shows how many people voted, never who. Filter by status, search, and sort by Trending, Most wanted, Most discussed or Recent.
- **Hear back from Axiom:** Replies from the team are signed Axiom. Every request shows where it stands: Under review, Planned, In progress, Completed, or Rejected with the reason why.
- **The roadmap:** The **Roadmap** tab shows what's Planned, what's In progress and what was recently Completed.
- **No account needed:** There's nothing to sign up for. The board makes up a two-word name for you, such as "Tidy Otter", and your browser keeps it for next time. A quick check from Cloudflare runs while you post a new request, then gets out of the way.

### Good to know

- **Your work still stays on your device.** The calculator sends nothing to the board. The board is a website of its own, and what you post there is public, so leave out your name and school. The privacy notice now explains what the board keeps and how to have a post removed. Press-to-Test hides the Feedback link.

### Under the hood

- The feedback board is `feedback/`: a second Cloudflare Worker (`axiom-feedback`), separate from the calculator's. Posts, comments and votes are in D1 and attachments in R2. Each browser's random id is hashed into its name (`feedback/shared/names.ts`), and the Worker confirms Cloudflare Turnstile's token before saving a new post, refusing posts rather than skipping the check without its keys (`verifyHuman` in `feedback/worker/index.ts`). The maintainer signs in at the unlinked `/admin` as Axiom to comment, edit titles, set statuses, delete, and drag roadmap cards (Alt+arrows from the keyboard).
- The board's agent API, behind the `AGENT_TOKEN` bearer token, reads every post, comment, status and roadmap column, and comments, posts and edits as Axiom. It never deletes. It is an MCP server at `/mcp` (`board_overview`, `list_posts`, `get_post`, `get_roadmap`, `export_board`, `add_comment`, `create_post`, `update_post`; `feedback/worker/agent.ts`) with the same tools as JSON under `/api/agent/`. The site and agents change posts through the same checks (`feedback/worker/writes.ts`). Deployment, from the Cloudflare dashboard or the CLI, is in `feedback/README.md`.
- The footer's Feedback link is in `screen/footer.tsx` (`tests/footer.e2e.ts`). `PRIVACY.md` gains "The feedback board" under "When information leaves your device", and `src/privacy.tsx`'s summary lists the board.
- `npm run feedback:dev`, `feedback:build` and `feedback:deploy` run the board locally (D1 and R2 simulated), build it, and deploy it through `@cloudflare/vite-plugin`. `wrangler`, `@cloudflare/vite-plugin` and `@cloudflare/workers-types` are new dev dependencies. The root `.gitignore` allows `feedback/wrangler.jsonc`, which holds no account IDs, secrets or domain.
- `scripts/make-release-hero.mjs` now draws 0.4.1's hero from a sample board it fills through the board's own API.

## [v0.4.0](https://github.com/notnooob/axiom/compare/v0.3.0...v0.4.0) — 2026-12-05

![Axiom 0.4: Analyze Graph marking a maximum, a zero and a minimum; the command palette; nine themes; the Add-ons store; sharing a document as a link; endless practice; and a TI-Nspire on a cable, round the words Axiom 0.4](assets/changelog/v0.4.0/hero.png)

We're excited to bring you Axiom 0.4, our biggest update yet. Axiom now talks to a real TI-Nspire over a USB cable, its menus match the handheld's in every app, a whole document fits in one link, and an add-on store lets you choose the extras you want. Here's what's new.

### Your handheld, on a cable

- **Open and save on the handheld:** Plug a TI-Nspire CX II into your computer and open **Handheld** in the header (in Chrome or Edge). You'll see its folders and files and how full it is. **Open** brings a document into Axiom, and **Save** writes it back to the handheld.
- **Send files across:** Send the document you have open, or files from your computer, to the handheld. You can also rename, copy and delete files and make folders, all from the keyboard if you like.
- [Handheld Extended](#addon:handheld-extended): It goes further, with the handheld's own screen live, so you can save it, record it or put it on a projector. It also drags files across, keeps documents in step on both sides, and backs up the whole handheld as one zip.

### Even closer to the handheld

- **Menus like the handheld's:** Every app's menus now match the handheld's, and each app has a context menu (ctrl then menu), so the keys you learn here work on the real thing.
- **Program Editor:** write TI-Basic functions and programs on a page beside your work, then check, store and run them. They travel in `.tns` files too.
- **Answers in the handheld's own forms:** `domain()` is new, `solve()` understands more of the handheld's forms, and exact answers are written the way the handheld writes them.
- **Graphs:** drag a line, parabola or sine wave to reshape it, and watch its function rewrite as you go. Hovering a graph names it.
- **Data & Statistics:** It has the handheld's pointer. Hover to read a point, click to select points, and drag a point to change the data behind it. You can also put a picture behind a plot (**doc ▸ Insert ▸ Image…**) and hide the page's text.
- **Lists & Spreadsheet:** select a block of cells with Shift and the arrows, then copy, cut, paste or empty it in one go. Columns can be moved and resized, formulas take ranges such as `a1:b3`, and statistics run straight from the sheet, recalculating as the data changes.
- **Notes:** Format text in fonts, sizes and colours, places sliders in the text, and gives maths boxes the handheld's options.
- **Geometry:** It names the object under the pointer, as the handheld does.
- **Python:** The `ti_image` module is here.
- **Press-to-Test:** Home ▸ Settings ▸ Press-to-Test… locks the calculator for a test. It keeps a separate set of documents and switches off the commands you choose and every add-on. Ending it brings your own documents back.
- **Touchpad and menus:** The touchpad's click works a dialog's checkboxes, lists and buttons. Long menus and dialogs show the handheld's scroll marks.

### Share and save

- **A document in a link:** **Share**, under the screen, puts a whole document in a link. The document travels inside the link itself, so nothing is uploaded anywhere. You can copy the link, send it from your device's share sheet or by email, or show it as a QR code.
- **Axiom files and backups:** Save a document as an **Axiom file**, which keeps everything, or as a `.tns` file. **My Documents ▸ Back Up Everything** saves all your documents in one zip.
- **More of your `.tns` files:** Files with Graphs & Geometry pages now open as Graphs and Geometry pages. If something on a page can't be brought across, Axiom tells you how many objects were left out. Larger documents open and save correctly too.
- **The installed app:** Axiom opens `.tns` and `.py` files from your computer and takes them from the share sheet on a phone. **Save** writes back to the file you opened.
- **LaTeX and MathML:** **doc ▸ Edit ▸ Copy as LaTeX** and **Copy as MathML** copy your maths for documents and websites. LaTeX pasted into the calculator turns back into maths.

### Add-ons

The new **Add-ons** store (the puzzle in the header) holds everything the handheld doesn't do. An add-on downloads only when you install it, then works offline. Each one says in plain words what it's allowed to do, and removing one can tidy away what it kept.

- [Practice](#addon:practice): endless derivative, antiderivative, equation, expanding and fraction questions, marked by the calculator itself, with hints and streaks.
- [Key Coach](#addon:keycoach): names a command and you find it in the real Calculator menu. Cards come back by spaced repetition until you know where everything lives.
- [Formula Sheets](#addon:formulas): six reference sheets, from algebra to finance. Insert any formula straight into the entry line.
- [Lessons](#addon:lessons): record the keys you press, tidy them into steps, and share a link that plays them back key by key.
- [Teacher Kit](#addon:teacher): write a quiz, print it or send it as a link. Students answer in a bar beside the calculator. Their answer codes mark choices and maths answers for you, and leave written answers and working for you to read.
- [Worksheet Export](#addon:worksheet): turn a document into a printable handout, or into Markdown, LaTeX or a Jupyter notebook.
- [Presenter](#addon:presenter): the calculator full screen for a class, with keycaps, a laser pointer and a connected handheld's screen.
- [Snapshot](#addon:snapshot): the screen as a tidy card for a slide or a chat.
- [Read Aloud](#addon:read-aloud): hear the entry line, the history or a Notes page, with the maths read as words.
- [Assistant](#addon:ai): the AI tutor is now an add-on. Its replies cite the calculator entries they came from (click one to see it ringed on the page), it names the documents it makes, and each chat is titled by its topic.
- **Packs:** Commands, key combinations and forms from GitHub repos (Add-ons ▸ Packs, off until you switch it on), run in a sandbox that can only reach what each pack declares.

### Make it yours

- **Themes and maths faces:** Nine themes lay out the keypad, screen and controls in different ways, and four maths faces set the type: Libertinus, STIX Two, Source Serif and Literata. Pick both in Settings (the gear).
- **Profiles:** **Profiles** in the header save your Document Settings with a theme and a maths face, so you can switch between subjects in one click.
- **Command palette:** It opens on any screen and reaches every menu command, page, variable and setting. Give a command your own alias or shortcut, or hide it:

:::keys Ctrl+Shift+K

- **Sounds:** Keys, menus and dialogs now make soft sounds. You can turn them off, or change the volume, in Settings.

### Also new

- **What's new:** This window. The version next to Axiom opens it, and it opens once by itself after an update. Each release shows its features as cards with a row of sections to jump between, and its picture opens full size with zoom.
- **Privacy:** A page at the foot of the window explains what Axiom does with your information. It opens on a map of where everything lives (what stays on your device, and the short list of what can ever leave it), then the full notice in numbered sections with a contents list that follows you as you read.
- **A new loading screen:** On your first visit, Axiom's seven apps light up one by one in their own colours as the maths engine downloads, beside a progress bar. After that it starts straight from your device.

### Fixed

- The keypad's **ctrl** and **shift** click like every other key, only one is on at a time, and they light up when you hold them on your keyboard.
- Dialog dropdowns no longer cut off their text, and long dialogs keep their fields clear of the scrollbar.
- History no longer clips an italic last letter, and a cell's maths shrinks to fit instead of being cut off.
- Graph labels keep clear of each other and the axes. Three page tabs keep clear of the title, and their arrows go to the previous and next page.
- Shift+F10 opens the Calculator's context menu.
- Lists & Spreadsheet keeps column A and the formula row in view after you scroll back.
- A long document title keeps both its ends in view.

### Under the hood

- Every add-on is a chunk of its own under `features/cas/addons/<id>/`, listed apart from the core in `precache.json` (`scripts/precache.mjs`). The service worker keeps only the installed ones.
- The interface moved from amicro to beUI components, and every control now has the same focus, hover, pressed and disabled states. Transitions respect reduced motion.
- Share links are packed and deflated against a frozen dictionary (`files/share-dictionary.ts`), leaving out what a document holds twice.
- The handheld link (`features/cas/link/`) is ported from libnspire and was checked on a real CX II. `?simcalc` puts a simulated calculator on the cable in development.
- Packs run in QuickJS in a worker (`features/cas/addons/packs/`).
- Code blocks load only the syntax highlighting they use.
- `/privacy` (`src/privacy.tsx`) cuts `PRIVACY.md` at its `##` headings into numbered sections, with a sticky contents list on wide screens that marks the section in view (an IntersectionObserver), after an opening drawn in React: where everything is kept, what leaves and when, what is never collected and what you control.
- The first visit's loading screen (`LoadingScreen` in `screen/dialogs.tsx`) lights the Home screen's app tiles (`HOME_APPS` in `files/home.tsx`) by the download's share, over a progress bar in Axiom's blue; the boot splash in `index.html` draws the same mark and name with an indeterminate bar.
- What's new draws a section's list as cards (`cardsOf` in `features/cas/screen/changelog.ts`): an item's bold lead or add-on link is its title, and an add-on's card wears its store tile. Fixed is a compact list, Under the hood a fold, and the modal is wider and taller (`screen/changelog-panel.tsx`).
- An end-to-end suite (`tests/*.e2e.ts`) drives the real app in Chromium.
- The README was rewritten with real screenshots (`scripts/readme-shots.mjs`), and release heroes are made by `scripts/make-release-hero.mjs`. `package.json`'s `homepage` is now `https://useaxiom.app`.

### Good to know

- [x] Press-to-Test still switches every add-on and pack off
- [x] My Documents survives the browser's clean-ups once you allow it (Settings ▸ Documents)
- [x] Axiom is still not an exam device: in an exam, use your handheld

> Packs are code written by other people. Axiom asks before Packs is switched on, a pack can only reach the calculator through the permissions its listing names, and Press-to-Test switches every pack off.

---

## [v0.3.0](https://github.com/notnooob/axiom/compare/v0.1.0...v0.3.0) — 2026-11-22

Axiom 0.3 filled in most of the handheld's menus, and made Axiom something you can install.

### Added

- **Statistics:** the rest of the handheld's tests, intervals and regressions, including sinusoidal and logistic regressions with residuals. Lists & Spreadsheet gained the full Statistics menu.
- **Calculator:** functions, programs and libraries, LU and QR decompositions, and the matrix dialog.
- **Graphs:** polar curves, sequence plots, equation templates, bounded area, analyze conics, the Actions menu, zoom box, user and data zooms, trace all and trace step, 3D graphing, path plots, and the geometry tools on a graph.
- **Data & Statistics:** dot, bar and pie charts, summary lists, sorting, labels, shading under a function, graph trace, variable bins, split categories, sliders and histogram scale.
- **Lists & Spreadsheet:** the Insert and Table menus, the cell line with its arrows, and `name:=` formulas.
- **Geometry:** hide and show, attributes, text, coordinates and equations, and the analytic window.
- **The doc menu:** Edit, the page sorter, problems and page layout.
- **Install as an app:** Use Axiom offline, with a QWERTY keypad layout and Handheld Setup options for the keypad, start-up and animations.
- **Settings:** Document Settings can become the default for new documents. Dialog dropdowns open as lists, as on the handheld.

### Fixed

- A save that fails now says so instead of hanging.
- `.tns` export keeps imported pages and functions.
- After the engine restarts, commands wait until your definitions are back.
- `log` typed with one argument is shown as log base 10.
