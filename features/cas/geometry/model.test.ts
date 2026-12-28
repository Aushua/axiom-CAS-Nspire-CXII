import { describe, expect, it } from "vitest";
import { withWindow } from "./geometry-app";
import { addSpec, analyticFrame, click, describe as read, geoAngleOf, graphAngleOf, inFrame, redefinePoint, remove, resolve, transformWith, type GeoObj, type GeoSpec } from "./model";

const build = (specs: GeoSpec[]) =>
  specs.reduce<GeoObj[]>((objs, s) => {
    const r = addSpec(objs, s);
    if ("error" in r) throw new Error(r.error);
    return r.objs;
  }, []);
const value = (objs: GeoObj[], id: string) => {
  const s = resolve(objs).get(id);
  return s?.t === "value" ? s.value : NaN;
};

describe("geometry", () => {
  const tri = build([
    { type: "point", name: "A", x: 0, y: 0 },
    { type: "point", name: "B", x: 4, y: 0 },
    { type: "point", name: "C", x: 0, y: 3 },
    { type: "triangle", name: "p1", points: ["A", "B", "C"] },
    { type: "segment", name: "s1", points: ["B", "C"] },
    { type: "length", name: "m1", of: ["s1"] },
    { type: "area", name: "m2", of: ["p1"] },
    { type: "angle", name: "m3", points: ["B", "A", "C"] },
    { type: "perimeter", name: "m4", of: ["p1"] },
  ]);

  it("measures a 3-4-5 triangle", () => {
    expect(value(tri, "m1")).toBeCloseTo(5);
    expect(value(tri, "m2")).toBeCloseTo(6);
    expect(value(tri, "m3")).toBeCloseTo(90);
    expect(value(tri, "m4")).toBeCloseTo(12);
  });

  it("moves what's built on a point when it's dragged", () => {
    const moved = addSpec(tri, { type: "point", name: "B", x: 8, y: 0 });
    if ("error" in moved) throw new Error(moved.error);
    expect(value(moved.objs, "m2")).toBeCloseTo(12);
    expect(value(moved.objs, "m1")).toBeCloseTo(Math.hypot(8, 3));
  });

  it("constructs midpoints, perpendiculars and intersections", () => {
    const objs = build([
      { type: "point", name: "A", x: 0, y: 0 },
      { type: "point", name: "B", x: 4, y: 0 },
      { type: "point", name: "C", x: 1, y: 3 },
      { type: "midpoint", name: "M", points: ["A", "B"] },
      { type: "perpendicular", name: "l9", through: "C", to: "AB" },
      { type: "intersection", name: "F", of: ["l9", "AB"] },
      { type: "circle", name: "c1", points: ["A"], radius: 5 },
      { type: "intersection", of: ["c1", "AB"] },
    ]);
    const s = resolve(objs);
    expect(s.get("M")).toEqual({ t: "pt", p: { x: 2, y: 0 } });
    expect(s.get("F")).toMatchObject({ t: "pt", p: { x: 1, y: 0 } });
    // The circle of radius 5 about A meets line AB at (±5, 0).
    const xs = read(objs).filter((o) => o.kind === "intersection" && o.id !== "F").map((o) => o.x as number).sort((a, b) => a - b);
    expect(xs).toEqual([-5, 5]);
  });

  it("removes what was built on a removed point", () => {
    expect(remove(tri, ["C"]).map((o) => o.id)).toEqual(["A", "B"]);
  });

  it("says what's missing", () => {
    expect(addSpec(tri, { type: "segment", points: ["A", "Z"] })).toEqual({ error: "there's no point Z" });
    expect(addSpec([], { type: "point", name: "a", x: 0, y: 0 })).toMatchObject({ error: expect.stringContaining("capital") });
  });

  it("builds a segment from two clicks, making the points where there are none", () => {
    const one = click([], "segment", [], null, { x: 1, y: 1 })!;
    expect(one.picked).toEqual(["A"]);
    const two = click(one.objs, "segment", one.picked, null, { x: 2, y: 5 })!;
    expect(two.built).toBe("s1");
    expect(two.objs.map((o) => o.id)).toEqual(["A", "B", "s1"]);
  });

  it("closes a polygon on its first point", () => {
    let st = { objs: [] as GeoObj[], picked: [] as string[] };
    for (const at of [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }]) st = click(st.objs, "polygon", st.picked, null, at)!;
    const done = click(st.objs, "polygon", st.picked, "A", { x: 0, y: 0 })!;
    expect(done.built).toBe("p1");
    expect(value(build([]).concat(done.objs, [{ id: "m1", kind: "measure", what: "area", of: ["p1"] }]), "m1")).toBeCloseTo(4);
  });

  const at = (objs: GeoObj[], id: string) => {
    const s = resolve(objs).get(id);
    return s?.t === "pt" ? [Number(s.p.x.toFixed(6)) + 0, Number(s.p.y.toFixed(6)) + 0] : null;
  };

  it("transforms: symmetry, reflection, translation, rotation, dilation", () => {
    const t = build([
      { type: "point", name: "O", x: 0, y: 0 },
      { type: "point", name: "P", x: 2, y: 1 },
      { type: "point", name: "Q", x: 1, y: 3 },
      { type: "symmetry", of: ["P"], through: "O" },
      { type: "reflection", of: ["Q"], to: "OP" },
      { type: "translation", of: ["Q"], points: ["O", "P"], name: "T" },
      { type: "rotation", of: ["P"], through: "O", angle: 90, name: "R" },
      { type: "circle", name: "c1", points: ["P"], radius: 1 },
      { type: "dilation", of: ["c1"], through: "O", factor: -2 },
    ]);
    expect(at(t, "P'")).toEqual([-2, -1]);
    expect(at(t, "Q'")).toEqual([3, -1]); // Q reflected in the line y = x/2
    expect(at(t, "T")).toEqual([3, 4]);
    expect(at(t, "R")).toEqual([-1, 2]);
    expect(resolve(t).get("c2")).toMatchObject({ t: "circle", c: { x: -4, y: -2 }, r: 2 });
    // Images follow what they were made from, and go when it goes.
    const moved = addSpec(t, { type: "point", name: "P", x: 4, y: 0 });
    if ("error" in moved) throw new Error(moved.error);
    expect(at(moved.objs, "P'")).toEqual([-4, 0]);
    expect(remove(t, ["O"]).map((o) => o.id)).toEqual(["P", "Q", "c1"]);
  });

  it("keeps a triangle's area under a reflection, and refuses what it can't do", () => {
    const r = addSpec(tri, { type: "reflection", of: ["p1"], to: "BC" });
    if ("error" in r) throw new Error(r.error);
    expect(r.id).toBe("p2");
    const m = addSpec(r.objs, { type: "area", name: "m9", of: ["p2"] });
    if ("error" in m) throw new Error(m.error);
    expect(value(m.objs, "m9")).toBeCloseTo(6);
    expect(addSpec(tri, { type: "rotation", of: ["p1"], through: "A" })).toMatchObject({ error: expect.stringContaining("angle") });
    expect(addSpec(tri, { type: "dilation", of: ["m1"], through: "A", factor: 2 })).toMatchObject({ error: expect.stringContaining("measurement") });
  });

  it("rotates by a measured angle", () => {
    const r = addSpec(tri, { type: "rotation", of: ["B"], through: "A", to: "m3", name: "R" });
    if ("error" in r) throw new Error(r.error);
    expect(at(r.objs, "R")).toEqual([0, 4]);
  });

  it("asks for the angle once a rotation has its object and centre", () => {
    const one = click(tri, "rotation", [], "B", { x: 4, y: 0 })!;
    const two = click(one.objs, "rotation", one.picked, "A", { x: 0, y: 0 })!;
    expect(two).toMatchObject({ picked: [], ask: ["B", "A"] });
    const done = transformWith(two.objs, "rotation", two.ask!, 180);
    if ("error" in done) throw new Error(done.error);
    expect(at(done.objs, done.built)).toEqual([-4, 0]);
  });

  it("draws an angle's arc the short way round", () => {
    const s = resolve(tri).get("m3");
    expect(s?.t === "value" && s.arc).toMatchObject({ c: { x: 0, y: 0 }, from: 0 });
    expect(s?.t === "value" && s.arc?.sweep).toBeCloseTo(Math.PI / 2);
  });

  it("stores a measurement in one variable at a time", () => {
    const a = addSpec(tri, { type: "length", name: "m7", of: ["s1"], store: "len" });
    if ("error" in a) throw new Error(a.error);
    const b = addSpec(a.objs, { type: "area", name: "m8", of: ["p1"], store: "len" });
    if ("error" in b) throw new Error(b.error);
    expect(b.objs.filter((o) => o.kind === "measure" && o.store === "len").map((o) => o.id)).toEqual(["m8"]);
    expect(addSpec(tri, { type: "area", of: ["p1"], store: "2x" })).toMatchObject({ error: expect.stringContaining("variable") });
  });
});

describe("hide/show, attributes, coordinates and equations", () => {
  const base: GeoObj[] = [
    { id: "A", kind: "point", x: 1, y: 2 },
    { id: "B", kind: "point", x: 3, y: 6 },
    { id: "C", kind: "point", x: 0, y: -1 },
    { id: "l1", kind: "line", a: "A", b: "B" },
    { id: "c1", kind: "circle", centre: "A", r: 2 },
    { id: "l2", kind: "line", a: "C", b: "A" },
  ];
  const text = (objs: GeoObj[], id: string) => {
    const s = resolve(objs).get(id);
    return s?.t === "value" ? s.text : undefined;
  };

  it("labels a point, a line and a circle, and follows them", () => {
    const objs: GeoObj[] = [...base, { id: "e1", kind: "coords", of: "A" }, { id: "e2", kind: "coords", of: "l1" }, { id: "e3", kind: "coords", of: "c1" }];
    expect(text(objs, "e1")).toBe("(1, 2)");
    expect(text(objs, "e2")).toBe("y=2x");
    expect(text(objs, "e3")).toBe("(x−1)²+(y−2)²=2²");
    const moved = objs.map((o) => (o.id === "A" ? { ...o, x: -1, y: 0 } : o));
    expect(text(moved, "e1")).toBe("(−1, 0)");
    expect(text(moved, "e2")).toBe("y=1.5x+1.5");
    expect(text(moved, "e3")).toBe("(x+1)²+y²=2²");
    expect(text([...base, { id: "e4", kind: "coords", of: "l2" }], "e4")).toBe("y=3x−1");
  });

  it("goes with its object, and isn't a measurement", () => {
    const objs: GeoObj[] = [...base, { id: "e1", kind: "coords", of: "l1" }];
    expect(remove(objs, ["B"]).some((o) => o.id === "e1")).toBe(false);
    // Measurement Transfer takes a measurement first: the label isn't one.
    expect(click(objs, "transfer", [], "e1", { x: 0, y: 0 })).toBeNull();
  });

  it("still works out hidden objects, and tells the agent", () => {
    const objs = base.map((o) => (o.id === "A" ? { ...o, hidden: true } : o.id === "l1" ? { ...o, attrs: { colour: "Red", style: "Dashed" as const } } : o));
    expect(resolve(objs).get("l1")).toBeDefined();
    const seen = read(objs);
    expect(seen.find((o) => o.id === "A")).toMatchObject({ hidden: true });
    expect(seen.find((o) => o.id === "l1")).toMatchObject({ attrs: { colour: "Red", style: "Dashed" } });
  });
});

describe("loci", () => {
  /** M runs along the locus's path as D goes round the circle, each figure its own; every read of a midpoint's `of` is counted (and past the limit, stopped). */
  const figure = (k: number, count: { n: number }, on?: string): GeoObj[] => {
    const mid = { id: `M${k}`, kind: "midpoint", of: [`D${k}`, `B${k}`] } as GeoObj;
    Object.defineProperty(mid, "of", {
      enumerable: true,
      get: () => {
        if (++count.n > 50_000) throw new Error("the loci are worked out inside one another");
        return [`D${k}`, `B${k}`];
      },
    });
    return [
      { id: `A${k}`, kind: "point", x: k, y: 0 },
      { id: `B${k}`, kind: "point", x: k + 4, y: 2 },
      { id: `c${k}`, kind: "circle", centre: `A${k}`, r: 2 },
      { id: `D${k}`, kind: "pointon", on: on ?? `c${k}`, t: 0.5 },
      mid,
      { id: `lo${k}`, kind: "locus", of: `M${k}`, driver: `D${k}` },
    ];
  };

  it("works each of eight out once, not inside the ones after it", () => {
    const count = { n: 0 };
    const objs = Array.from({ length: 8 }, (_, k) => figure(k, count)).flat();
    const shapes = resolve(objs);
    // 97 places of each driver, and a few looks at how each midpoint is built.
    expect(count.n).toBeLessThan(8 * 97 * 2);
    for (let k = 0; k < 8; k++) {
      const s = shapes.get(`lo${k}`);
      const path = s?.t === "curve" ? s.pieces[0]! : [];
      expect(path).toHaveLength(97);
      // Half the circle's size, about halfway between its centre and B.
      for (const q of path) expect(Math.hypot(q.x - (k + 2), q.y - 1)).toBeCloseTo(1);
    }
  });

  it("follows a point on another locus, whether or not its driver moves that one", () => {
    // The second driver runs along the first path, which stays still.
    const along = resolve([...figure(0, { n: 0 }), ...figure(1, { n: 0 }, "lo0")]).get("lo1");
    const path = along?.t === "curve" ? along.pieces[0]! : [];
    expect(path).toHaveLength(97);
    for (const q of path) expect(Math.hypot(q.x - 3.5, q.y - 1.5)).toBeCloseTo(0.5, 2);
    // The second driver carries the first path along, with P at the start of it: P's path is the segment, halved.
    const carried = resolve([
      { id: "E1", kind: "point", x: 0, y: 6 },
      { id: "E2", kind: "point", x: 4, y: 6 },
      { id: "s", kind: "segment", a: "E1", b: "E2" },
      { id: "B0", kind: "pointon", on: "s", t: 0.25 },
      { id: "A0", kind: "point", x: 0, y: 0 },
      { id: "c0", kind: "circle", centre: "A0", r: 2 },
      { id: "D0", kind: "pointon", on: "c0", t: 0.5 },
      { id: "M0", kind: "midpoint", of: ["D0", "B0"] },
      { id: "lo0", kind: "locus", of: "M0", driver: "D0" },
      { id: "P", kind: "pointon", on: "lo0", t: 0 },
      { id: "lo1", kind: "locus", of: "P", driver: "B0" },
    ]).get("lo1");
    const moved = carried?.t === "curve" ? carried.pieces[0]! : [];
    expect(moved).toHaveLength(97);
    expect(moved[0]).toMatchObject({ x: expect.closeTo(1), y: expect.closeTo(3) });
    expect(moved[96]).toMatchObject({ x: expect.closeTo(3), y: expect.closeTo(3) });
  });

  it("goes through its point where a slider or the page's radians decide where that is", () => {
    const objs: GeoObj[] = [
      { id: "A", kind: "point", x: 0, y: 0 },
      { id: "c", kind: "circle", centre: "A", r: 2 },
      { id: "D", kind: "pointon", on: "c", t: 0 },
      { id: "n", kind: "calc", expr: "k", vars: {}, at: { x: 0, y: 0 } },
      { id: "K", kind: "point", x: 5, y: 0 },
      { id: "Q", kind: "transform", op: "rotation", of: "D", by: ["K", "n"] },
      { id: "lo", kind: "locus", of: "Q", driver: "D" },
    ];
    const shapes = resolve(objs, { vars: { k: Math.PI / 2 }, angle: "rad" });
    const [q, lo] = [shapes.get("Q"), shapes.get("lo")];
    // D is where the path starts, at t 0, and Q is D a quarter turn about K.
    expect(q).toMatchObject({ t: "pt", p: { x: expect.closeTo(5), y: expect.closeTo(-3) } });
    expect(lo?.t === "curve" && lo.pieces[0]![0]).toEqual({ x: expect.closeTo(5), y: expect.closeTo(-3) });
  });
});

// An opened file's analytic window whose units aren't centimetres: 4 to a cm across, 3 up (checked on a real CX II CAS).
describe("figures in an analytic window", () => {
  const unit = { x: 4, y: 3 };
  const window = { xmin: -10, xmax: 10, ymin: -5, ymax: 10, xscl: 2, yscl: 5 };
  const inside: GeoObj[] = [
    { id: "P", kind: "point", x: 0, y: 0, unit },
    { id: "Q", kind: "point", x: 1, y: 1, unit },
    { id: "s", kind: "segment", a: "P", b: "Q" },
    { id: "m", kind: "measure", what: "length", of: ["s"] },
    { id: "e", kind: "coords", of: "Q" },
    { id: "R", kind: "transform", op: "rotation", of: "Q", by: ["P"], amount: 90 },
  ];
  const outside: GeoObj[] = [
    { id: "A", kind: "point", x: 5, y: 0 },
    { id: "B", kind: "point", x: 8, y: 4 },
    { id: "t", kind: "segment", a: "A", b: "B" },
    { id: "n", kind: "measure", what: "length", of: ["t"] },
  ];
  const objs = [...inside, ...outside];
  const text = (list: GeoObj[], id: string) => {
    const s = resolve(list).get(id);
    return s?.t === "value" ? s.text : undefined;
  };
  const frame = analyticFrame({ analytic: true, unit, window })!;

  it("are measured and turned in its units, the page's own in cm", () => {
    expect([text(objs, "m"), text(objs, "e"), text(objs, "n")]).toEqual(["5 u", "(4, 3)", "5 cm"]);
    // (4, 3) turned to (−3, 4), which is 0.75 cm to the left and 1.33 up.
    expect(resolve(objs).get("R")).toEqual({ t: "pt", p: { x: expect.closeTo(-0.75), y: expect.closeTo(4 / 3) } });
    expect(read(objs).find((o) => o.id === "Q")).toMatchObject({ x: 4, y: 3, inAnalyticWindow: true });
  });

  it("take new points drawn in the frame, and join nothing on the page", () => {
    const inFrameAt = { x: -1, y: 1 };
    expect(click(objs, "segment", ["P"], null, inFrameAt, frame)?.objs.at(-2)).toMatchObject({ kind: "point", ...inFrameAt, unit });
    expect(click(objs, "segment", ["P"], null, { x: 6, y: 1 }, frame)).toBeNull();
    expect(click(objs, "segment", ["P"], "A", { x: 5, y: 0 }, frame)).toBeNull();
    expect(click(objs, "segment", ["A"], null, inFrameAt, frame)).toBeNull();
    expect(redefinePoint(objs, "Q", "t", { x: 6.5, y: 2 }).find((o) => o.id === "Q")).toMatchObject({ kind: "point", unit });
    expect(inFrame(frame, { x: 9, y: 1 })).toEqual({ x: 2.5, y: 1 });
  });

  it("keep their coordinates when Window Settings changes the range, the frame staying where it is", () => {
    const p = withWindow({ kind: "geometry", id: 1, analytic: true, unit, window, objects: objs }, { ...window, xmin: 0, xmax: 5, ymin: 0, ymax: 30 });
    expect(p.unit).toEqual({ x: 1, y: 6 });
    expect([text(p.objects, "e"), text(p.objects, "n")]).toEqual(["(4, 3)", "5 cm"]);
    const [f, a] = [analyticFrame(p)!, p.objects.find((o) => o.id === "A") as { x: number }];
    expect([f.xmax - f.xmin, f.ymax - f.ymin]).toEqual([5, 5]);
    expect(a.x - f.xmin).toBeCloseTo(5 - frame.xmin);
  });
});

describe("angles in gradians", () => {
  const at = (x: number, y: number, id: string, unit?: { x: number; y: number }): GeoObj => ({ id, kind: "point", x, y, ...(unit ? { unit } : {}) });
  const angle = (id: string, p: string): GeoObj => ({ id, kind: "measure", what: "angle", of: [`B${p}`, `A${p}`, `C${p}`] });
  const unit = { x: 2, y: 2 };

  it("writes the analytic window's in the Graphing Angle and the page's in its own", () => {
    const objs: GeoObj[] = [at(0, 0, "A"), at(1, 0, "B"), at(0, 1, "C"), angle("m", ""), at(5, 0, "Aw", unit), at(6, 0, "Bw", unit), at(5, 1, "Cw", unit), angle("w", "w")];
    const shapes = resolve(objs, { angle: "deg", graphAngle: "grad" });
    expect(shapes.get("m")).toMatchObject({ value: expect.closeTo(90), text: "90°" });
    expect(shapes.get("w")).toMatchObject({ value: expect.closeTo(100), text: "100 grad" });
  });

  it("turns by a measured one, and takes sin of it, but turns by a typed amount in degrees", () => {
    const objs: GeoObj[] = [
      at(0, 0, "A"), at(1, 0, "B"), at(0, 1, "C"), angle("m", ""),
      { id: "R", kind: "transform", op: "rotation", of: "B", by: ["A", "m"] },
      { id: "T", kind: "transform", op: "rotation", of: "B", by: ["A"], amount: 90 },
      { id: "s", kind: "calc", expr: "sin(a)", vars: { a: "m" }, at: { x: 0, y: 0 } },
    ];
    const shapes = resolve(objs, { angle: "grad" });
    for (const id of ["R", "T"]) expect(shapes.get(id)).toMatchObject({ p: { x: expect.closeTo(0), y: expect.closeTo(1) } });
    expect(shapes.get("s")).toMatchObject({ value: expect.closeTo(1) });
  });

  it("Auto is the document's, and a new Geometry page's angle is degrees whatever that is", () => {
    expect(graphAngleOf({}, "grad")).toBe("grad");
    expect(graphAngleOf({ gsettings: { graphAngle: "Radian" } }, "grad")).toBe("rad");
    expect(geoAngleOf({}, "grad")).toBe("deg");
    expect(geoAngleOf({ gsettings: { geoAngle: "Auto" } }, "grad")).toBe("grad");
  });
});
