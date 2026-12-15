// The book's example models as seed data. Positions (x, y) are hand-placed
// on a 0–100 grid so each diagram keeps its familiar arrangement.

const r = (num, den) => num / den;

/**
 * Kidney stones: Charig et al., BMJ 1986 (292:879), success = stones gone or
 * under 2 mm at three months. Treatment A = open surgery, B = percutaneous
 * nephrolithotomy. Counts (successes / patients):
 *   A small 81/87   A large 192/263   A total 273/350
 *   B small 234/270 B large 55/80     B total 289/350
 */
export const kidneyCounts = [
  { size: "small", treatment: "A", success: 81, n: 87 },
  { size: "large", treatment: "A", success: 192, n: 263 },
  { size: "small", treatment: "B", success: 234, n: 270 },
  { size: "large", treatment: "B", success: 55, n: 80 }
];

export const kidneyStones = (() => {
  const c = Object.fromEntries(kidneyCounts.map((d) => [`${d.treatment}${d.size}`, d]));
  const nSmall = c.Asmall.n + c.Bsmall.n;
  const nLarge = c.Alarge.n + c.Blarge.n;
  const total = nSmall + nLarge;
  const pr = (d) => [r(d.success, d.n), 1 - r(d.success, d.n)];
  return {
    title: "Kidney stones (Charig et al., 1986)",
    variables: [
      { name: "S", label: "Stone size", states: ["small", "large"], cpt: [r(nSmall, total), r(nLarge, total)], x: 50, y: 15 },
      {
        name: "T", label: "Treatment", states: ["A", "B"], parents: ["S"],
        cpt: [r(c.Asmall.n, nSmall), r(c.Bsmall.n, nSmall), r(c.Alarge.n, nLarge), r(c.Blarge.n, nLarge)],
        x: 18, y: 75
      },
      {
        name: "R", label: "Success", states: ["yes", "no"], parents: ["S", "T"],
        // parents order S, T; T varies faster than S; R's own state fastest
        cpt: [...pr(c.Asmall), ...pr(c.Bsmall), ...pr(c.Alarge), ...pr(c.Blarge)],
        x: 82, y: 75
      }
    ],
    edges: [["S", "T"], ["S", "R"], ["T", "R"]]
  };
})();

/** Monty Hall: the host's choice is a collider of your door and the car's door. */
export const montyHall = (() => {
  const doors = ["1", "2", "3"];
  const cpt = [];
  for (const you of doors)
    for (const car of doors) {
      const allowed = doors.filter((d) => d !== you && d !== car);
      for (const h of doors) cpt.push(allowed.includes(h) ? 1 / allowed.length : 0);
    }
  return {
    title: "Let's Make a Deal",
    variables: [
      { name: "Y", label: "Your door", states: doors, cpt: [1 / 3, 1 / 3, 1 / 3], x: 18, y: 20 },
      { name: "C", label: "Car door", states: doors, cpt: [1 / 3, 1 / 3, 1 / 3], x: 82, y: 20 },
      { name: "H", label: "Host opens", states: doors, parents: ["Y", "C"], cpt, x: 50, y: 80 }
    ],
    edges: [["Y", "H"], ["C", "H"]]
  };
})();

/**
 * Berkson's paradox, as a toy: two independent traits, and you only see
 * people who were admitted (the collider). Probabilities are illustrative.
 */
export function berkson(pA = 0.3, pB = 0.3) {
  // admitted if either trait is present, rarely otherwise
  const admit = { "00": 0.02, "01": 0.6, "10": 0.6, "11": 0.95 };
  const cpt = [];
  for (const a of ["1", "0"]) for (const b of ["1", "0"]) cpt.push(admit[a + b], 1 - admit[a + b]);
  return {
    title: "Berkson's paradox",
    variables: [
      { name: "A", label: "Disease A", states: ["1", "0"], cpt: [pA, 1 - pA], x: 18, y: 20 },
      { name: "B", label: "Disease B", states: ["1", "0"], cpt: [pB, 1 - pB], x: 82, y: 20 },
      { name: "H", label: "Hospitalised", states: ["1", "0"], parents: ["A", "B"], cpt, x: 50, y: 80 }
    ],
    edges: [["A", "H"], ["B", "H"]]
  };
}

/**
 * Wright's 1920 guinea-pig diagram, in structure: an offspring's coat pattern
 * is caused by heredity (H), environment shared by litter mates (E), and
 * irregular development (D). Two litter mates share E and have correlated H
 * through their parents. Coefficients are adjustable, not Wright's estimates.
 */
export function wrightGuineaPigs({ h = 0.6, e = 0.3, hh = 0.5 } = {}) {
  return {
    title: "Wright (1920): heredity, environment, development",
    variables: [
      { name: "G", label: "Parents' genes", x: 50, y: 8 },
      { name: "H1", label: "Heredity, pup 1", x: 20, y: 38 },
      { name: "H2", label: "Heredity, pup 2", x: 80, y: 38 },
      { name: "E", label: "Shared environment", x: 50, y: 50 },
      { name: "P1", label: "Pattern, pup 1", x: 20, y: 88 },
      { name: "P2", label: "Pattern, pup 2", x: 80, y: 88 }
    ],
    edges: [
      ["G", "H1", Math.sqrt(hh)], ["G", "H2", Math.sqrt(hh)],
      ["H1", "P1", h], ["H2", "P2", h],
      ["E", "P1", e], ["E", "P2", e]
    ]
  };
}

/** Galton: parents' heights cause children's heights; regression runs both ways. */
export const galton = {
  title: "Galton's families",
  variables: [
    { name: "F", label: "Father", x: 20, y: 20 },
    { name: "M", label: "Mother", x: 80, y: 20 },
    { name: "C", label: "Child", x: 50, y: 80 }
  ],
  edges: [["F", "C"], ["M", "C"]]
};

/**
 * The same kidney-stone counts under a different story: suppose treatment
 * changed the stone (T -> S -> R), as a drug might change blood pressure.
 * The table is identical; the causal answer flips back.
 */
export const kidneyAsMediator = (() => {
  const c = Object.fromEntries(kidneyCounts.map((d) => [`${d.treatment}${d.size}`, d]));
  const nA = c.Asmall.n + c.Alarge.n;
  const nB = c.Bsmall.n + c.Blarge.n;
  const pr = (d) => [d.success / d.n, 1 - d.success / d.n];
  return {
    title: "Same table, mediator story",
    variables: [
      { name: "T", label: "Treatment", states: ["A", "B"], cpt: [nA / (nA + nB), nB / (nA + nB)], x: 18, y: 75 },
      {
        name: "S", label: "Stone size (after)", states: ["small", "large"], parents: ["T"],
        cpt: [c.Asmall.n / nA, c.Alarge.n / nA, c.Bsmall.n / nB, c.Blarge.n / nB],
        x: 50, y: 15
      },
      {
        name: "R", label: "Success", states: ["yes", "no"], parents: ["S", "T"],
        cpt: [...pr(c.Asmall), ...pr(c.Bsmall), ...pr(c.Alarge), ...pr(c.Blarge)],
        x: 82, y: 75
      }
    ],
    edges: [["T", "S"], ["S", "R"], ["T", "R"]]
  };
})();

// ---------- Chapter 7 ----------

/**
 * Smoking → tar → cancer with an unobserved "smoking gene" confounding
 * smoking and cancer. Probabilities are illustrative, not real data.
 */
export function smokingFrontDoor({ gene = 0.3, smokeIfGene = 0.8, smokeOtherwise = 0.2, tarIfSmoke = 0.95, tarOtherwise = 0.05 } = {}) {
  // P(cancer | gene, tar): gene and tar both raise risk
  const cancer = { "11": 0.5, "10": 0.3, "01": 0.2, "00": 0.05 };
  const cpt = [];
  for (const u of ["1", "0"]) for (const t of ["1", "0"]) cpt.push(cancer[u + t], 1 - cancer[u + t]);
  return {
    title: "Front door: smoking, tar, cancer",
    variables: [
      { name: "U", label: "Smoking gene", states: ["1", "0"], cpt: [gene, 1 - gene], latent: true, x: 50, y: 10 },
      { name: "X", label: "Smoking", states: ["1", "0"], parents: ["U"], cpt: [smokeIfGene, 1 - smokeIfGene, smokeOtherwise, 1 - smokeOtherwise], x: 12, y: 80 },
      { name: "M", label: "Tar deposits", states: ["1", "0"], parents: ["X"], cpt: [tarIfSmoke, 1 - tarIfSmoke, tarOtherwise, 1 - tarOtherwise], x: 50, y: 80 },
      { name: "Y", label: "Cancer", states: ["1", "0"], parents: ["U", "M"], cpt, x: 88, y: 80 }
    ],
    edges: [["U", "X"], ["U", "Y"], ["X", "M"], ["M", "Y"]]
  };
}

/**
 * John Snow, On the Mode of Communication of Cholera (2nd ed., 1855), Table IX:
 * cholera deaths in the first seven weeks of the 1854 epidemic, by water supplier.
 */
export const snowTableIX = [
  { supplier: "Southwark & Vauxhall", houses: 40046, deaths: 1263 },
  { supplier: "Lambeth", houses: 26107, deaths: 98 },
  { supplier: "Rest of London", houses: 256423, deaths: 1422 }
];

/** Snow's natural experiment as an instrument (linear, standardised, illustrative coefficients). */
export function snowInstrument({ zx = 0.7, xy = 0.4, ux = 0.5, uy = 0.5 } = {}) {
  return {
    title: "Water company as an instrument",
    variables: [
      { name: "Z", label: "Supplied by S&V", x: 8, y: 75 },
      { name: "X", label: "Sewage in water", x: 45, y: 75 },
      { name: "Y", label: "Cholera", x: 88, y: 75 },
      { name: "U", label: "Poverty, miasma…", latent: true, x: 66, y: 12 }
    ],
    edges: [["Z", "X", zx], ["X", "Y", xy], ["U", "X", ux], ["U", "Y", uy]]
  };
}

// ---------- Chapter 8 ----------

/**
 * Pearl's firing squad. Roots are exogenous: the court order, and (optionally)
 * rifleman A's nerves. Everything else is a deterministic function.
 */
export function firingSquad({ pOrder = 0.5, pNervous = 0.1 } = {}) {
  const det = (f) => f.flatMap((on) => (on ? [1, 0] : [0, 1]));
  return {
    title: "The firing squad",
    variables: [
      { name: "CO", label: "Court order", states: ["yes", "no"], cpt: [pOrder, 1 - pOrder], x: 50, y: 6 },
      { name: "N", label: "A is nervous", states: ["yes", "no"], cpt: [pNervous, 1 - pNervous], x: 8, y: 30 },
      { name: "C", label: "Captain signals", states: ["yes", "no"], parents: ["CO"], cpt: det([true, false]), x: 50, y: 32 },
      // A fires if the captain signals OR A is nervous (parents C, N; N varies fastest)
      { name: "A", label: "Rifleman A fires", states: ["yes", "no"], parents: ["C", "N"], cpt: det([true, true, true, false]), x: 25, y: 62 },
      { name: "B", label: "Rifleman B fires", states: ["yes", "no"], parents: ["C"], cpt: det([true, false]), x: 75, y: 62 },
      { name: "D", label: "Prisoner dies", states: ["yes", "no"], parents: ["A", "B"], cpt: det([true, true, true, false]), x: 50, y: 92 }
    ],
    edges: [["CO", "C"], ["C", "A"], ["N", "A"], ["C", "B"], ["A", "D"], ["B", "D"]]
  };
}

/** A linear salary model: education → experience → salary, education → salary. Illustrative coefficients. */
export const salary = {
  title: "Education, experience, salary",
  variables: [
    { name: "ED", label: "Education (0–2)", x: 15, y: 20 },
    { name: "EX", label: "Experience (yrs)", intercept: 10, x: 15, y: 82 },
    { name: "S", label: "Salary ($)", intercept: 50000, x: 85, y: 50 }
  ],
  edges: [["ED", "EX", -3], ["ED", "S", 8000], ["EX", "S", 2000]]
};

// ---------- Chapter 9 ----------

/**
 * After Barbara Burks (1926): parents' intelligence affects a child's both
 * directly (heredity) and through the home environment it helps create.
 * Structure only; coefficients are adjustable, not Burks' estimates.
 */
export function burks({ a = 0.5, b = 0.4, c = 0.45 } = {}) {
  return {
    title: "After Burks (1926): nature and nurture",
    variables: [
      { name: "P", label: "Parents' intelligence", x: 12, y: 75 },
      { name: "H", label: "Home environment", x: 50, y: 12 },
      { name: "C", label: "Child's intelligence", x: 88, y: 75 }
    ],
    edges: [["P", "H", a], ["H", "C", b], ["P", "C", c]]
  };
}

/** Berkeley graduate admissions, fall 1973, six largest departments (R: datasets::UCBAdmissions). */
export function berkeleyModel(rows) {
  const depts = [...new Set(rows.map((r) => r.Dept))].sort();
  const n = (f) => rows.filter(f).reduce((s, r) => s + r.Freq, 0);
  const total = n(() => true);
  const genders = ["Male", "Female"];
  const pG = genders.map((g) => n((r) => r.Gender === g) / total);
  const pD = genders.flatMap((g) => depts.map((d) => n((r) => r.Gender === g && r.Dept === d) / n((r) => r.Gender === g)));
  const pA = genders.flatMap((g) => depts.flatMap((d) => {
    const adm = n((r) => r.Gender === g && r.Dept === d && r.Admit === "Admitted") / n((r) => r.Gender === g && r.Dept === d);
    return [adm, 1 - adm];
  }));
  return {
    title: "Berkeley admissions, 1973",
    variables: [
      { name: "G", label: "Gender", states: genders, cpt: pG, x: 12, y: 75 },
      { name: "D", label: "Department", states: depts, parents: ["G"], cpt: pD, x: 50, y: 12 },
      { name: "A", label: "Admitted", states: ["yes", "no"], parents: ["G", "D"], cpt: pA, x: 88, y: 75 }
    ],
    edges: [["G", "D"], ["D", "A"], ["G", "A"]]
  };
}

// ---------- Chapter 3 ----------

const yesNo = ["yes", "no"];
const cond = (...pYes) => pYes.flatMap((p) => [p, 1 - p]);

/**
 * Pearl's Holmes story: Holmes's burglar alarm, his neighbours Watson and
 * Mrs Gibbon, and a radio report of an earthquake. Numbers are illustrative,
 * adapted from the classic alarm network (priors raised so explaining away shows).
 */
export const holmes = {
  title: "Mr Holmes's alarm",
  variables: [
    { name: "B", label: "Burglary", states: yesNo, cpt: cond(0.01), x: 15, y: 10 },
    { name: "E", label: "Earthquake", states: yesNo, cpt: cond(0.02), x: 65, y: 10 },
    { name: "R", label: "Radio report", states: yesNo, parents: ["E"], cpt: cond(0.9, 0.001), x: 95, y: 50 },
    { name: "A", label: "Alarm", states: yesNo, parents: ["B", "E"], cpt: cond(0.95, 0.94, 0.29, 0.001), x: 40, y: 50 },
    { name: "W", label: "Watson calls", states: yesNo, parents: ["A"], cpt: cond(0.9, 0.05), x: 15, y: 92 },
    { name: "G", label: "Gibbon calls", states: yesNo, parents: ["A"], cpt: cond(0.7, 0.01), x: 65, y: 92 }
  ],
  edges: [["B", "A"], ["E", "A"], ["E", "R"], ["A", "W"], ["A", "G"]]
};

/** The sprinkler network: a loop (cloudy → sprinkler/rain → wet grass). Illustrative numbers, in the style of the familiar textbook example. */
export const sprinkler = {
  title: "Cloudy, sprinkler, rain, wet grass",
  variables: [
    { name: "C", label: "Cloudy", states: yesNo, cpt: cond(0.5), x: 50, y: 8 },
    { name: "S", label: "Sprinkler", states: yesNo, parents: ["C"], cpt: cond(0.1, 0.5), x: 12, y: 50 },
    { name: "R", label: "Rain", states: yesNo, parents: ["C"], cpt: cond(0.8, 0.2), x: 88, y: 50 },
    { name: "W", label: "Wet grass", states: yesNo, parents: ["S", "R"], cpt: cond(0.99, 0.9, 0.9, 0), x: 50, y: 92 }
  ],
  edges: [["C", "S"], ["C", "R"], ["S", "W"], ["R", "W"]]
};

/**
 * In the spirit of Pearl's airport example: your bag either made the plane or
 * it didn't (50/50), and if it did it reaches the carousel at a uniformly
 * random minute in the first ten. Illustrative numbers.
 */
export function luggage({ prior = 0.5, minutes = 10 } = {}) {
  const times = Array.from({ length: minutes + 1 }, (_, t) => String(t));
  const cpt = [];
  for (const b of yesNo) for (const t of times) {
    const p = b === "yes" ? +t / minutes : 0;
    cpt.push(p, 1 - p);
  }
  return {
    title: "Did my bag make the plane?",
    variables: [
      { name: "B", label: "Bag on plane", states: yesNo, cpt: cond(prior), x: 15, y: 15 },
      { name: "T", label: "Minutes waited", states: times, cpt: times.map(() => 1 / times.length), x: 85, y: 15 },
      { name: "C", label: "Bag on carousel", states: yesNo, parents: ["B", "T"], cpt, x: 50, y: 85 }
    ],
    edges: [["B", "C"], ["T", "C"]]
  };
}

/** The three junctions, as tiny binary networks. Illustrative numbers. */
export function junction(kind) {
  const pos = { A: { x: 10, y: 50 }, B: { x: 50, y: 50 }, C: { x: 90, y: 50 } };
  const s = ["1", "0"];
  if (kind === "chain")
    return {
      title: "Chain: A → B → C",
      variables: [
        { name: "A", label: "A", states: s, cpt: cond(0.5), ...pos.A },
        { name: "B", label: "B", states: s, parents: ["A"], cpt: cond(0.9, 0.2), ...pos.B },
        { name: "C", label: "C", states: s, parents: ["B"], cpt: cond(0.8, 0.1), ...pos.C }
      ],
      edges: [["A", "B"], ["B", "C"]]
    };
  if (kind === "fork")
    return {
      title: "Fork: A ← B → C",
      variables: [
        { name: "B", label: "B", states: s, cpt: cond(0.5), ...pos.B },
        { name: "A", label: "A", states: s, parents: ["B"], cpt: cond(0.9, 0.2), ...pos.A },
        { name: "C", label: "C", states: s, parents: ["B"], cpt: cond(0.8, 0.1), ...pos.C }
      ],
      edges: [["B", "A"], ["B", "C"]]
    };
  return {
    title: "Collider: A → B ← C",
    variables: [
      { name: "A", label: "A", states: s, cpt: cond(0.5), ...pos.A },
      { name: "C", label: "C", states: s, cpt: cond(0.5), ...pos.C },
      { name: "B", label: "B", states: s, parents: ["A", "C"], cpt: cond(0.95, 0.7, 0.7, 0.05), ...pos.B }
    ],
    edges: [["A", "B"], ["C", "B"]]
  };
}
