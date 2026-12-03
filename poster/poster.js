// Builds the poster's data-driven figures. build.py waits for
// window.POSTER_READY before printing.

const h = (tag, attrs = {}, children = []) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k === "style") el.style.cssText = v;
    else el.setAttribute(k, v);
  }
  for (const c of [].concat(children)) el.append(c);
  return el;
};

// ---------------------------------------------------------------------------
// LoopCraft filmstrips: ground-truth frames sampled across 1,024-frame videos.
// ---------------------------------------------------------------------------
(function filmstrips() {
  const host = document.getElementById("filmstrips");
  const videos = ["005_301"];
  const frames = Array.from({ length: 8 }, (_, i) => Math.round((i * 1023) / 7));
  const pad = (n) => String(n).padStart(4, "0");
  videos.forEach((v) => {
    host.append(
      h(
        "div",
        { class: "filmstrip" },
        frames.map((f) => h("img", { src: `assets/dataset/${v}/${pad(f)}.png` })),
      ),
    );
  });
  host.append(
    h(
      "div",
      { class: "filmstrip-axis" },
      frames.map((f, i) => h("div", {}, i === 0 ? "Frame 0" : String(f))),
    ),
  );

  // Upside-down-U double arrow marking a revisit between two frames. It sits in
  // the empty space above the strip (absolutely positioned, so it takes no room).
  const REVISIT = [1, 5]; // tile indices: frames 146 and 731
  const tiles = host.querySelectorAll(".filmstrip img");
  const hostBox = host.getBoundingClientRect();
  const cx = (i) => {
    const b = tiles[i].getBoundingClientRect();
    return b.left - hostBox.left + b.width / 2;
  };
  const NS = "http://www.w3.org/2000/svg";
  const H = 72; // arc height above the tiles
  const GAP = 4; // space between arrow tips and tiles
  const R = 28; // corner radius
  const HEAD = 16; // arrowhead size
  const x1 = cx(REVISIT[0]);
  const x2 = cx(REVISIT[1]);
  const top = 22;
  const bottom = H - GAP;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "revisit");
  svg.setAttribute("width", hostBox.width);
  svg.setAttribute("height", H);
  svg.style.top = `${-H}px`;
  const mk = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    svg.append(n);
    return n;
  };
  mk("path", {
    d: `M${x1},${bottom - HEAD} V${top + R} Q${x1},${top} ${x1 + R},${top} H${x2 - R} Q${x2},${top} ${x2},${top + R} V${bottom - HEAD}`,
    fill: "none", stroke: "#111", "stroke-width": 4,
  });
  [x1, x2].forEach((x) =>
    mk("path", { d: `M${x - HEAD * 0.7},${bottom - HEAD} L${x + HEAD * 0.7},${bottom - HEAD} L${x},${bottom} Z`, fill: "#111" }),
  );
  const mid = (x1 + x2) / 2;
  mk("rect", { x: mid - 90, y: top - 24, width: 180, height: 48, fill: "#fff" });
  const label = mk("text", {
    x: mid, y: top, "text-anchor": "middle", "dominant-baseline": "central",
    "font-family": "Inter", "font-size": 36, "font-weight": 700, fill: "#111",
  });
  label.textContent = "Revisit";
  host.append(svg);
})();

// ---------------------------------------------------------------------------
// Autoencoder pipeline: image pyramids and token pyramids.
// ---------------------------------------------------------------------------
(function autoencoderPipeline() {
  const SIZES = [200, 98, 47, 22];
  document.querySelectorAll("[data-pyramid]").forEach((el) => {
    SIZES.forEach((s) => el.append(h("img", { class: "ae-img", src: el.dataset.pyramid, style: `width:${s}px` })));
  });

  const LEVELS = [8, 4, 2, 1];
  document.querySelectorAll("[data-tokens]").forEach((el) => {
    const keep = el.dataset.tokens;
    LEVELS.forEach((n, level) => {
      const filled = keep === "all" || Number(keep) === level;
      const grid = h("div", { class: "tok-grid", style: `grid-template-columns: repeat(${n}, auto)` });
      for (let i = 0; i < n * n; i++) grid.append(h("div", { class: filled ? "tok" : "tok empty" }));
      el.append(grid);
    });
  });
})();

// ---------------------------------------------------------------------------
// Autoencoder results: hierarchical vs. mean-pooled reconstructions per level.
// ---------------------------------------------------------------------------
(function autoencoderResults() {
  const host = document.getElementById("ae-results");
  const dir = "assets/autoencoder/002-032_f0676";
  const tokens = [256, 64, 16, 4];

  host.append(h("div"));
  host.append(h("div", { class: "col-head", html: "Ground Truth<span>&nbsp;</span>" }));
  tokens.forEach((t, l) =>
    host.append(h("div", { class: "col-head", html: `Level ${l}<span>${t} tokens</span>` })),
  );

  const rows = [
    ["Hierarchical<br />(Ours)", ""],
    ["Mean&#8209;Pooled<br />(Typical)", "_cascaded"],
  ];
  rows.forEach(([label, suffix]) => {
    host.append(h("div", { class: "row-head", html: label }));
    host.append(h("img", { src: `${dir}/gt.png` }));
    tokens.forEach((_, l) =>
      host.append(h("img", { src: `${dir}/loopcraft_autoencoder${suffix}_level${l}.png` })),
    );
  });
})();

// ---------------------------------------------------------------------------
// Coarse-to-fine rollout: static rendering of the website's animation data.
// Values: 0 = not shown to the model, 1 = context, 2 = denoised (target).
// Cells that are neither are "fixed" (already generated) or "pending".
// ---------------------------------------------------------------------------
(function rollout() {
  const host = document.getElementById("rollout");
  const frames = window.MILLIVID_ROLLOUT;
  const STEPS = 6; // coarse, medium, then four fine steps: one full cycle
  const ROWS = frames[0].length;
  const COLS = frames[0][0].length;
  const PAD_L = 1;
  const PAD_R = 1;
  const TOK = [256, 64, 16];
  const LEVEL_NAME = ["Fine", "Medium", "Coarse"];
  const css = getComputedStyle(document.documentElement);
  const C = (v) => css.getPropertyValue(v).trim();

  // First step in which each cell is denoised; the left edge of step 0's
  // target region marks everything earlier as already generated.
  const firstGen = Array.from({ length: ROWS }, () => new Array(COLS).fill(Infinity));
  frames.forEach((f, fi) =>
    f.forEach((row, r) => row.forEach((v, c) => {
      if (v === 2 && fi < firstGen[r][c]) firstGen[r][c] = fi;
    })),
  );
  let initialFixed = COLS;
  frames[0].forEach((row) => row.forEach((v, c) => { if (v === 2) initialFixed = Math.min(initialFixed, c); }));

  const color = (step, r, gc) => {
    const d = gc - PAD_L;
    const inGrid = d >= 0 && d < COLS;
    const v = inGrid ? frames[step][r][d] : 0;
    if (v === 1) return C("--ctx");
    if (v === 2) return C("--gen");
    const fixed = d < initialFixed || (inGrid && firstGen[r][d] < step);
    return fixed ? C("--fixed") : C("--pending");
  };

  const cellsFor = (rows, cols, colorAt) => {
    const g = h("div", { class: "cells", style: `grid-template-columns: repeat(${cols}, auto)` });
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) g.append(h("div", { class: "cell", style: `background:${colorAt(r, c)}` }));
    return g;
  };

  const grid = h("div", { class: "rollout-grid" });
  const VIS = PAD_L + COLS + PAD_R;

  grid.append(h("div"));
  grid.append(h("div", { class: "rollout-axis" }, [h("span", {}, "Frame index →"), h("span", {}, "rows: 256 / 64 / 16 tokens per frame")]));
  grid.append(h("div", { class: "rollout-head" }, "Tokens"));

  for (let s = 0; s < STEPS; s++) {
    const level = frames[s].findIndex((row) => row.includes(2));
    const counts = frames[s].map((row) => row.filter((v) => v > 0).length);
    const sum = counts.reduce((a, n, r) => a + n * TOK[r], 0);
    const parts = counts.map((n, r) => `${n * TOK[r]}`).join(" + ");
    grid.append(h("div", { class: "rollout-step" }, `${LEVEL_NAME[level]} step`));
    grid.append(cellsFor(ROWS, VIS, (r, c) => color(s, r, c)));
    grid.append(h("div", { class: "rollout-tokens", html: `<span class="parts">${parts} =</span> <span class="sum">${sum}</span>` }));
  }

  grid.append(h("div", { class: "rollout-divider" }));

  // Standard rollout with the same budget: 2 context + 2 target frames at 256 tokens.
  const STD = [1, 1, 2, 2];
  const stdStart = PAD_L + initialFixed - 2;
  grid.append(h("div", { class: "rollout-step" }, "Standard rollout"));
  grid.append(
    cellsFor(1, VIS, (r, c) => {
      const d = c - stdStart;
      if (d >= 0 && d < STD.length) return STD[d] === 1 ? C("--ctx") : C("--gen");
      return d < 0 ? C("--fixed") : C("--pending");
    }),
  );
  grid.append(h("div", { class: "rollout-tokens", html: `<span class="parts">4 × 256 =</span> <span class="sum">1024</span>` }));

  host.append(grid);

  const sw = (v, label) => h("span", {}, [h("span", { class: "swatch", style: `background:${C(v)}` }), label]);
  host.append(
    h("div", { class: "rollout-legend" }, [
      sw("--ctx", "Context"),
      sw("--gen", "Target"),
      sw("--fixed", "Already generated"),
      sw("--pending", "Not yet generated"),
    ]),
  );
})();

// ---------------------------------------------------------------------------
// Qualitative comparison grid.
// ---------------------------------------------------------------------------
(function qualitative() {
  const host = document.getElementById("qual");
  const v = host.dataset.video;
  const offsets = [16, 64, 256, 512, 768];
  const rows = [
    ["gt", "Ground Truth", ""],
    ["millivid", "MilliVid (Ours)", "c-millivid"],
    ["framepack", "FramePack", "c-framepack"],
    ["fullres", "Full-Res. Rollout", "c-fullres"],
  ];
  host.append(h("div"));
  offsets.forEach((k) => host.append(h("div", { class: "col-head" }, `+${k} frames`)));
  rows.forEach(([key, label, cls]) => {
    host.append(h("div", { class: `row-head ${cls}` }, label));
    offsets.forEach((k) =>
      host.append(
        h("div", { class: key === "millivid" ? "ours" : "" }, [
          h("img", { src: `assets/results/${v}/${key}_${String(k).padStart(3, "0")}.png` }),
        ]),
      ),
    );
  });
})();

// ---------------------------------------------------------------------------
// Quality vs. consistency line charts (data from the project website).
// ---------------------------------------------------------------------------
(function qualityConsistency() {
  const data = window.QUALITY_CONSISTENCY;
  const NS = "http://www.w3.org/2000/svg";
  const css = getComputedStyle(document.documentElement);
  const COLORS = {
    ncwwsaan52rr: css.getPropertyValue("--c-millivid").trim(),
    dj1luygiga68: css.getPropertyValue("--c-framepack").trim(),
    uxl1hf3ibsou: css.getPropertyValue("--c-fullres").trim(),
  };
  const PW = 640;
  const PH = 330;
  const X_MAX = 768;
  const X_TICKS = [0, 256, 512, 768];
  const FONT = 30;

  const METRICS = {
    lpips: {
      yMin: 0, yMax: 0.85, yTicks: [0, 0.2, 0.4, 0.6, 0.8], fmt: (v) => v.toFixed(1),
      xOf: (i) => i + 1,
      refs: [
        { v: data.lpips_worst, label: "Random Frames" },
        { v: data.lpips_best, label: "Autoencoded Frames" },
      ],
    },
    fvd: {
      yMin: -110, yMax: 870, yTicks: [0, 200, 400, 600, 800], fmt: String,
      xOf: (i) => (i + 1) * 16,
      refs: [{ v: data.fvd_best, label: "Autoencoded Frames", below: true }],
    },
  };

  const el = (name, attrs, text) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    return n;
  };

  document.querySelectorAll("#qc .qc-plot").forEach((host) => {
    const cfg = METRICS[host.dataset.metric];
    const series = data[host.dataset.metric];
    const x = (f) => (f / X_MAX) * PW;
    const y = (v) => (1 - (v - cfg.yMin) / (cfg.yMax - cfg.yMin)) * PH;
    const svg = el("svg", { viewBox: `0 0 ${PW} ${PH}`, "font-family": "Inter", "font-size": FONT });

    cfg.yTicks.forEach((t) => {
      svg.append(el("line", { x1: 0, x2: PW, y1: y(t), y2: y(t), stroke: "#e5e8ee", "stroke-width": 2 }));
      svg.append(el("text", { x: -14, y: y(t), "text-anchor": "end", "dominant-baseline": "central", fill: "#5b6472" }, cfg.fmt(t)));
    });
    X_TICKS.forEach((t) =>
      svg.append(el("text", { x: x(t), y: PH + 40, "text-anchor": "middle", fill: "#5b6472" }, String(t))),
    );
    cfg.refs.forEach((r) => {
      svg.append(el("line", { x1: 0, x2: PW, y1: y(r.v), y2: y(r.v), stroke: "#8a94a3", "stroke-width": 3, "stroke-dasharray": "10 8" }));
      svg.append(el("text", {
        x: 10, y: r.below ? y(r.v) + 12 : y(r.v) - 12,
        "dominant-baseline": r.below ? "hanging" : "auto", fill: "#8a94a3", "font-size": 28,
      }, r.label));
    });
    // Draw the worst method first so ours sits on top.
    Object.keys(series).reverse().forEach((id) => {
      const pts = series[id].map((v, i) => `${x(cfg.xOf(i)).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
      svg.append(el("polyline", {
        points: pts, fill: "none", stroke: COLORS[id], "stroke-width": 5,
        "stroke-linejoin": "round", "stroke-linecap": "round",
      }));
    });
    svg.append(el("path", { d: `M0,0 V${PH} H${PW}`, fill: "none", stroke: "#111", "stroke-width": 3 }));
    host.append(svg);
  });
})();

// ---------------------------------------------------------------------------
// Signal readiness once fonts and images have loaded.
// ---------------------------------------------------------------------------
Promise.all([
  document.fonts.ready,
  ...Array.from(document.images).map((img) =>
    img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = r; }),
  ),
]).then(() => { window.POSTER_READY = true; });
