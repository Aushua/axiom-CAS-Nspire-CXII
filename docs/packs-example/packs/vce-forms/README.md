# VCE Forms

Press **Alt+Enter** on a Calculator page, or open **Packs ▸ VCE Forms ▸ Choose Form…** from the menu, to see what's on the entry line in other forms. If the line is empty, it uses the last answer.

Each form is worked out before it's offered, and you see the result under the list as you move through it. Forms that don't apply, or that give the same answer as Enter, are left out.

| Form | Shape | Command entered |
|---|---|---|
| Proper fraction | q(x) + r(x)/d(x) | `propFrac(…)` |
| Factorised | a(x − p)(x − q) | `factor(…)` |
| Turning point | a(x − h)² + k | `completeSquare(…, x)` |
| Expanded | ax² + bx + c | `expand(…)` |
| Common denominator | n(x)/d(x) | `comDenom(…)` |
| Rectangular | a + bi | `▶Rect` |
| Polar | r∠θ | `▶Polar` |

Choosing **OK** puts the command on the entry line and enters it, so your history shows the command that gives the form. Nothing about the answer itself changes.

**Settings:** *Start on the form I chose last time* opens the list at your last pick.

Want a different key? Change it on this pack's entry in Add-ons ▸ Packs. Want another form? This pack's `main.js` is a short list: copy the pack into a repo of your own and add one.
