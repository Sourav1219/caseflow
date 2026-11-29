/**
 * Our own Lottie animation (no third-party asset): a stethoscope whose chest piece pulses while a
 * heartbeat trace draws itself. Built in code so the colours come from the theme (passed in), not
 * from a file. 400 x 300 canvas, 60 fps, 2.5 s loop.
 */
export type Rgb = [number, number, number];

type Point = [number, number];

const FRAMES = 150;

const still = (k: unknown) => ({ a: 0, k });

function keys(frames: [number, number[]][]) {
  return {
    a: 1,
    k: frames.map(([t, s]) => ({ t, s, i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } })),
  };
}

function transform(extra: Record<string, unknown> = {}) {
  return {
    o: still(100),
    r: still(0),
    p: still([0, 0, 0]),
    a: still([0, 0, 0]),
    s: still([100, 100, 100]),
    ...extra,
  };
}

const groupTransform = {
  ty: "tr",
  p: still([0, 0]),
  a: still([0, 0]),
  s: still([100, 100]),
  r: still(0),
  o: still(100),
};

const stroke = (color: Rgb, width: number, opacity = 100) => ({
  ty: "st",
  c: still([...color, 1]),
  o: still(opacity),
  w: still(width),
  lc: 2,
  lj: 2,
});

/** A path through `points`; `tangents` are [in, out] handles relative to each point. */
function path(points: Point[], tangents?: [Point, Point][]) {
  return {
    ty: "sh",
    ks: still({
      c: false,
      v: points,
      i: points.map((_, n) => tangents?.[n]?.[0] ?? [0, 0]),
      o: points.map((_, n) => tangents?.[n]?.[1] ?? [0, 0]),
    }),
  };
}

const ellipse = (center: Point, diameter: number) => ({
  ty: "el",
  p: still(center),
  s: still([diameter, diameter]),
});

function layer(index: number, name: string, items: unknown[], ks = transform()) {
  return {
    ddd: 0,
    ty: 4,
    ind: index,
    nm: name,
    sr: 1,
    ks,
    ao: 0,
    shapes: [{ ty: "gr", nm: name, it: [...items, groupTransform] }],
    ip: 0,
    op: FRAMES,
    st: 0,
    bm: 0,
  };
}

export function heartbeatAnimation({
  line,
  accent,
  animated,
}: {
  line: Rgb;
  accent: Rgb;
  animated: boolean;
}) {
  const tubes = [
    // Left and right ear tubes joining in a U.
    path(
      [
        [110, 46],
        [105, 100],
        [150, 150],
        [195, 100],
        [190, 46],
      ],
      [
        [
          [0, 0],
          [-6, 16],
        ],
        [
          [-2, -18],
          [2, 30],
        ],
        [
          [-26, 0],
          [26, 0],
        ],
        [
          [-2, 30],
          [2, -18],
        ],
        [
          [6, 16],
          [0, 0],
        ],
      ],
    ),
    // Down from the U and round to the chest piece.
    path(
      [
        [150, 150],
        [215, 205],
        [290, 130],
      ],
      [
        [
          [0, 0],
          [0, 38],
        ],
        [
          [-40, 0],
          [48, 0],
        ],
        [
          [0, 56],
          [0, 0],
        ],
      ],
    ),
  ];

  const trace = path([
    [20, 250],
    [110, 250],
    [128, 232],
    [144, 250],
    [170, 250],
    [186, 196],
    [206, 288],
    [222, 250],
    [250, 250],
    [270, 236],
    [292, 250],
    [380, 250],
  ]);

  const trim = animated
    ? {
        ty: "tm",
        s: keys([
          [55, [0]],
          [140, [100]],
        ]),
        e: keys([
          [0, [0]],
          [80, [100]],
        ]),
        o: still(0),
        m: 1,
      }
    : { ty: "tm", s: still(0), e: still(100), o: still(0), m: 1 };

  const pulse = animated
    ? keys([
        [0, [100, 100, 100]],
        [38, [100, 100, 100]],
        [46, [116, 116, 100]],
        [60, [100, 100, 100]],
        [FRAMES, [100, 100, 100]],
      ])
    : still([100, 100, 100]);

  return {
    v: "5.7.4",
    fr: 60,
    ip: 0,
    op: FRAMES,
    w: 400,
    h: 300,
    assets: [],
    layers: [
      layer(1, "trace", [trace, trim, stroke(accent, 5)]),
      layer(
        2,
        "chest piece",
        [ellipse([0, 0], 54), ellipse([0, 0], 20), stroke(line, 7)],
        transform({ p: still([290, 103, 0]), s: pulse }),
      ),
      layer(3, "tubes", [...tubes, stroke(line, 7)]),
      layer(4, "ear tips", [ellipse([110, 40], 12), ellipse([190, 40], 12), stroke(line, 7)]),
      layer(5, "trace guide", [trace, stroke(line, 2, 18)]),
    ],
  };
}
