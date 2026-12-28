// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A real matrix's eigenvalues in the order the handheld lists them (eigVl):
 * the order the classic balance, reduce-to-Hessenberg and shifted-QR method
 * finds them in, each at its place on the diagonal. Giac's are in another
 * order, and sorting doesn't give the handheld's: eigVl([[3,8][1,2]]) is
 * {5.37228,−0.372281}, eigVl([[2,0][0,−3]]) is {2.,−3.} and
 * eigVl([[1,0,0][0,−2,0][0,0,2]]) is {1.,−2.,2.} there (checked on a real
 * CX II CAS). The method is the textbook one (balanc, elmhes and hqr, as
 * published in Numerical Recipes and EISPACK), written here from its description.
 *
 * And its eigenvectors (eigVc), the columns in the same order, each of length
 * one and with the sign the same method leaves it (eltran and hqr2).
 */

const RADIX = 2;

/**
 * Balances a: first moves rows and columns that already isolate an eigenvalue
 * (a row or column with nothing off the diagonal) to the bottom or the left,
 * then scales the rest so row and column norms are close. Returns the rows
 * low…igh still to be worked; the others' eigenvalues are on the diagonal.
 * And what was done to each: the row it changed places with, or its scale.
 */
function balance(a: number[][], n: number): { low: number; igh: number; scale: number[] } {
  const scale = new Array<number>(n + 1).fill(1);
  let k = 1;
  let l = n;
  const exchange = (j: number, m: number) => {
    if (j === m) return;
    for (let i = 1; i <= l; i++) [a[i]![j], a[i]![m]] = [a[i]![m]!, a[i]![j]!];
    for (let i = k; i <= n; i++) [a[j]![i], a[m]![i]] = [a[m]![i]!, a[j]![i]!];
  };
  // Rows isolating an eigenvalue, pushed down.
  rows: for (;;) {
    for (let j = l; j >= 1; j--) {
      let isolated = true;
      for (let i = 1; i <= l; i++) if (i !== j && a[j]![i] !== 0) isolated = false;
      if (isolated) {
        exchange(j, l);
        scale[l] = j;
        if (l === 1) return { low: k, igh: l, scale };
        l--;
        continue rows;
      }
    }
    break;
  }
  // Columns isolating an eigenvalue, pushed left.
  cols: for (;;) {
    for (let j = k; j <= l; j++) {
      let isolated = true;
      for (let i = k; i <= l; i++) if (i !== j && a[i]![j] !== 0) isolated = false;
      if (isolated) {
        exchange(j, k);
        scale[k] = j;
        k++;
        continue cols;
      }
    }
    break;
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = k; i <= l; i++) {
      let c = 0;
      let r = 0;
      for (let j = k; j <= l; j++)
        if (j !== i) {
          c += Math.abs(a[j]![i]!);
          r += Math.abs(a[i]![j]!);
        }
      if (c === 0 || r === 0) continue;
      let g = r / RADIX;
      let f = 1;
      const s = c + r;
      while (c < g) {
        f *= RADIX;
        c *= RADIX * RADIX;
      }
      g = r * RADIX;
      while (c >= g) {
        f /= RADIX;
        c /= RADIX * RADIX;
      }
      if ((c + r) / f < 0.95 * s) {
        g = 1 / f;
        scale[i]! *= f;
        changed = true;
        for (let j = k; j <= n; j++) a[i]![j]! *= g;
        for (let j = 1; j <= l; j++) a[j]![i]! *= f;
      }
    }
  }
  return { low: k, igh: l, scale };
}

/** Reduces to upper Hessenberg form by elimination with pivoting; returns the row each step pivoted on. */
function hessenberg(a: number[][], n: number, low: number, igh: number): number[] {
  const pivots: number[] = [];
  for (let m = low + 1; m < igh; m++) {
    let x = 0;
    let i = m;
    for (let j = m; j <= igh; j++)
      if (Math.abs(a[j]![m - 1]!) > Math.abs(x)) {
        x = a[j]![m - 1]!;
        i = j;
      }
    pivots[m] = i;
    if (i !== m) {
      for (let j = m - 1; j <= n; j++) [a[i]![j], a[m]![j]] = [a[m]![j]!, a[i]![j]!];
      for (let j = 1; j <= n; j++) [a[j]![i], a[j]![m]] = [a[j]![m]!, a[j]![i]!];
    }
    if (x)
      for (i = m + 1; i <= igh; i++) {
        let y = a[i]![m - 1]!;
        if (y) {
          y /= x;
          a[i]![m - 1] = y;
          for (let j = m; j <= n; j++) a[i]![j]! -= y * a[m]![j]!;
          for (let j = 1; j <= igh; j++) a[j]![m]! += y * a[j]![i]!;
        }
      }
  }
  return pivots;
}

/** What `hessenberg` did, as a matrix. */
function reduction(a: number[][], n: number, low: number, igh: number, pivots: number[]): number[][] {
  const z = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => Number(i === j)));
  for (let m = igh - 1; m > low; m--) {
    for (let i = m + 1; i <= igh; i++) z[i]![m] = a[i]![m - 1]!;
    const i = pivots[m]!;
    if (i === m) continue;
    for (let j = m; j <= igh; j++) {
      z[m]![j] = z[i]![j]!;
      z[i]![j] = 0;
    }
    z[i]![m] = 1;
  }
  return z;
}

const sign = (a: number, b: number) => (b >= 0 ? Math.abs(a) : -Math.abs(a));

/**
 * Eigenvalues of an upper Hessenberg matrix by the shifted QR method, at their places 1…n; null if it doesn't settle.
 * With z, a is taken all the way to triangular form and z collects the turns that did it.
 */
function qr(a: number[][], n: number, low: number, igh: number, z0?: number[][]): { re: number; im: number }[] | null {
  const wr = new Array<number>(n + 1).fill(0);
  const wi = new Array<number>(n + 1).fill(0);
  let anorm = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = Math.max(i - 1, 1); j <= n; j++) anorm += Math.abs(a[i]![j]!);
    // Isolated by the balancing: on the diagonal already.
    if (i < low || i > igh) wr[i] = a[i]![i]!;
  }
  let nn = igh;
  let t = 0;
  let p = 0, q = 0, r = 0, s = 0, w = 0, x = 0, y = 0, z = 0;
  while (nn >= low) {
    let its = 0;
    let l: number;
    do {
      for (l = nn; l >= low + 1; l--) {
        s = Math.abs(a[l - 1]![l - 1]!) + Math.abs(a[l]![l]!);
        if (s === 0) s = anorm;
        if (Math.abs(a[l]![l - 1]!) + s === s) {
          a[l]![l - 1] = 0;
          break;
        }
      }
      x = a[nn]![nn]!;
      if (l === nn) {
        a[nn]![nn] = wr[nn] = x + t;
        wi[nn--] = 0;
      } else {
        y = a[nn - 1]![nn - 1]!;
        w = a[nn]![nn - 1]! * a[nn - 1]![nn]!;
        if (l === nn - 1) {
          p = 0.5 * (y - x);
          q = p * p + w;
          z = Math.sqrt(Math.abs(q));
          x += t;
          a[nn]![nn] = x;
          a[nn - 1]![nn - 1] = y + t;
          if (q >= 0) {
            z = p + sign(z, p);
            wr[nn - 1] = wr[nn] = x + z;
            if (z) wr[nn] = x - w / z;
            wi[nn - 1] = wi[nn] = 0;
            if (z0) {
              const below = a[nn]![nn - 1]!;
              const [c, d] = [z / Math.hypot(below, z), below / Math.hypot(below, z)];
              const turn = (row: number[], i: number, other: number[], j: number) => {
                const u = row[i]!;
                row[i] = c * u + d * other[j]!;
                other[j] = c * other[j]! - d * u;
              };
              for (let j = nn - 1; j <= n; j++) turn(a[nn - 1]!, j, a[nn]!, j);
              for (let i = 1; i <= nn; i++) turn(a[i]!, nn - 1, a[i]!, nn);
              for (let i = low; i <= igh; i++) turn(z0[i]!, nn - 1, z0[i]!, nn);
            }
          } else {
            wr[nn - 1] = wr[nn] = x + p;
            wi[nn - 1] = -(wi[nn] = z);
          }
          nn -= 2;
        } else {
          if (its === 30) return null;
          if (its === 10 || its === 20) {
            t += x;
            for (let i = 1; i <= nn; i++) a[i]![i]! -= x;
            s = Math.abs(a[nn]![nn - 1]!) + Math.abs(a[nn - 1]![nn - 2]!);
            y = x = 0.75 * s;
            w = -0.4375 * s * s;
          }
          ++its;
          let m: number;
          for (m = nn - 2; m >= l; m--) {
            z = a[m]![m]!;
            r = x - z;
            s = y - z;
            p = (r * s - w) / a[m + 1]![m]! + a[m]![m + 1]!;
            q = a[m + 1]![m + 1]! - z - r - s;
            r = a[m + 2]![m + 1]!;
            s = Math.abs(p) + Math.abs(q) + Math.abs(r);
            p /= s;
            q /= s;
            r /= s;
            if (m === l) break;
            const u = Math.abs(a[m]![m - 1]!) * (Math.abs(q) + Math.abs(r));
            const v = Math.abs(p) * (Math.abs(a[m - 1]![m - 1]!) + Math.abs(z) + Math.abs(a[m + 1]![m + 1]!));
            if (u + v === v) break;
          }
          for (let i = m + 2; i <= nn; i++) {
            a[i]![i - 2] = 0;
            if (i !== m + 2) a[i]![i - 3] = 0;
          }
          for (let k = m; k <= nn - 1; k++) {
            if (k !== m) {
              p = a[k]![k - 1]!;
              q = a[k + 1]![k - 1]!;
              r = 0;
              if (k !== nn - 1) r = a[k + 2]![k - 1]!;
              if ((x = Math.abs(p) + Math.abs(q) + Math.abs(r)) !== 0) {
                p /= x;
                q /= x;
                r /= x;
              }
            }
            if ((s = sign(Math.sqrt(p * p + q * q + r * r), p)) !== 0) {
              if (k === m) {
                if (l !== m) a[k]![k - 1] = -a[k]![k - 1]!;
              } else a[k]![k - 1] = -s * x;
              p += s;
              x = p / s;
              y = q / s;
              z = r / s;
              q /= p;
              r /= p;
              for (let j = k; j <= (z0 ? n : nn); j++) {
                p = a[k]![j]! + q * a[k + 1]![j]!;
                if (k !== nn - 1) {
                  p += r * a[k + 2]![j]!;
                  a[k + 2]![j]! -= p * z;
                }
                a[k + 1]![j]! -= p * y;
                a[k]![j]! -= p * x;
              }
              const mmin = nn < k + 3 ? nn : k + 3;
              for (const [at, from, to] of z0 ? ([[a, 1, mmin], [z0, low, igh]] as const) : ([[a, l, mmin]] as const))
                for (let i = from; i <= to; i++) {
                  p = x * at[i]![k]! + y * at[i]![k + 1]!;
                  if (k !== nn - 1) {
                    p += z * at[i]![k + 2]!;
                    at[i]![k + 2]! -= p * r;
                  }
                  at[i]![k + 1]! -= p * q;
                  at[i]![k]! -= p;
                }
            }
          }
        }
      }
    } while (l < nn - 1);
  }
  return wr.slice(1).map((re, i) => ({ re, im: wi[i + 1]! }));
}

/** A square matrix's eigenvalues in the handheld's order, or null (not square, not numbers, no convergence). */
export function eigenvalues(m: number[][]): { re: number; im: number }[] | null {
  const n = m.length;
  if (!n || m.some((row) => row.length !== n || row.some((v) => !Number.isFinite(v)))) return null;
  // 1-based, as the method is written.
  const a = [new Array<number>(n + 1).fill(0), ...m.map((row) => [0, ...row])];
  const { low, igh } = balance(a, n);
  hessenberg(a, n, low, igh);
  return qr(a, n, low, igh);
}

/** A square matrix's eigenvectors as the handheld gives them, the columns in `eigenvalues`' order; null where they aren't all real. */
export function eigenvectors(m: number[][]): number[][] | null {
  const n = m.length;
  if (!n || m.some((row) => row.length !== n || row.some((v) => !Number.isFinite(v)))) return null;
  const a = [new Array<number>(n + 1).fill(0), ...m.map((row) => [0, ...row])];
  const { low, igh, scale } = balance(a, n);
  const z = reduction(a, n, low, igh, hessenberg(a, n, low, igh));
  const values = qr(a, n, low, igh, z);
  if (!values || values.some((v) => v.im !== 0)) return null;
  let norm = 0;
  for (let i = 1; i <= n; i++) for (let j = Math.max(i - 1, 1); j <= n; j++) norm += Math.abs(a[i]![j]!);
  // The triangular matrix's own eigenvectors, a column at a time from its diagonal up.
  for (let en = n; en >= 1; en--) {
    a[en]![en] = 1;
    for (let i = en - 1; i >= 1; i--) {
      let sum = 0;
      for (let j = i + 1; j <= en; j++) sum += a[i]![j]! * a[j]![en]!;
      let w = values[i - 1]!.re - values[en - 1]!.re;
      if (w === 0) for (w = norm; norm + w > norm; ) w *= 0.01;
      a[i]![en] = -sum / w;
    }
  }
  for (let i = 1; i <= n; i++) if (i < low || i > igh) for (let j = i; j <= n; j++) z[i]![j] = a[i]![j]!;
  for (let j = n; j >= low; j--)
    for (let i = low; i <= igh; i++) {
      let sum = 0;
      for (let k = low; k <= Math.min(j, igh); k++) sum += z[i]![k]! * a[k]![j]!;
      z[i]![j] = sum;
    }
  // The balancing undone: the scales, then the exchanges, last one first.
  for (let i = low; i <= igh; i++) for (let j = 1; j <= n; j++) z[i]![j]! *= scale[i]!;
  for (const i of [...Array.from({ length: low - 1 }, (_, k) => low - 1 - k), ...Array.from({ length: n - igh }, (_, k) => igh + 1 + k)]) [z[i], z[scale[i]!]] = [z[scale[i]!]!, z[i]!];
  const lengths = Array.from({ length: n }, (_, j) => Math.hypot(...z.slice(1).map((row) => row[j + 1]!)));
  return z.slice(1).map((row) => row.slice(1).map((v, j) => v / lengths[j]!));
}
