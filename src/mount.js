'use strict';
// Rules, geometry and load moment of the wheelchair mount generator.
// All lengths in mm, angles in degrees. Tube axis along Z, accessory side is +X.
const { g, fixed } = require('./pyfmt');
const { PyNum, fromNumber } = require('./pyjson');

const BANNER = 'Wheelchair mount generator. Not a medical device. Not load tested.';
const LOAD_TEXT = 'Not load tested. Check the clamp often. Do not mount anything heavier than this example.';

const EAR_X = 10.0; // ear thickness along X
const ARM_T = 12.0; // arm thickness along Y
const EMBED = 2.0; // accessory overlap into the arm end
const WALL_T = 3.0; // wall thickness of the phone and tablet holders
const GUSSET = 8.0; // block behind a phone or tablet holder

const BOLTS = {
  M4: { hole: 4.4, flats: 7.3, head: 7.0, size: 4 },
  M5: { hole: 5.4, flats: 8.3, head: 8.5, size: 5 },
  M6: { hole: 6.4, flats: 10.3, head: 10.0, size: 6 },
};
const STD_TUBES = [19.0, 22.2, 25.4, 28.6, 31.8];

// A range keeps the text of its limits, because the error message prints them as written.
const range = (lo, hi, def) => ({ lo: Number(lo), hi: Number(hi), loText: lo, hiText: hi, def });

const COMMON = {
  tube_diameter: range('15.0', '35.0', 22.2),
  liner_allowance: range('0.0', '3.0', 1.0),
  clamp_width: range('15', '40', 25),
  clamp_wall: range('3', '8', 5),
  clamp_gap: range('2', '6', 3),
  arm_length: range('0', '120', 40),
};
const ACCESSORY_KEYS = {
  phone: {
    tilt_angle: range('0', '60', 20), device_width: range('55', '95', 78),
    device_thickness: range('7', '16', 11), cradle_lip: range('3', '15', 6),
    cradle_height: range('50', '140', 90),
  },
  tablet: {
    tilt_angle: range('0', '60', 20), device_width: range('140', '280', 180),
    device_thickness: range('6', '14', 9), cradle_lip: range('3', '15', 8),
  },
  cup: {
    cup_top_diameter: range('55', '100', 85), cup_bottom_diameter: range('45', '90', 65),
    cup_depth: range('50', '120', 80), holder_wall: range('2.0', '5.0', 2.4),
  },
};
const CHOICES = { bolt_size: ['M4', 'M5', 'M6'], accessory: ['phone', 'cup', 'tablet'] };

function defaults(accessory) {
  const p = {};
  for (const [k, r] of Object.entries(COMMON)) p[k] = r.def;
  p.bolt_size = 'M5';
  p.accessory = accessory;
  for (const [k, r] of Object.entries(ACCESSORY_KEYS[accessory])) p[k] = r.def;
  return p;
}

const PRESETS = {
  'CUP-22': defaults('cup'),
  'CUP-25': { ...defaults('cup'), tube_diameter: 25.4 },
  'PHONE-22': defaults('phone'),
  'PHONE-19': { ...defaults('phone'), tube_diameter: 19.0, arm_length: 0 },
  'TABLET-25': { ...defaults('tablet'), tube_diameter: 25.4, arm_length: 30 },
  'PHONE-32': { ...defaults('phone'), tube_diameter: 31.8, tilt_angle: 45 },
};

// ---------- validation ----------

// Turn a plain object of settings into the document form that validate() reads.
function docFrom(obj) {
  return new Map(Object.entries(obj).map(([k, v]) => [k, typeof v === 'number' ? fromNumber(v) : v]));
}

const isNumber = (v) => v instanceof PyNum && Number.isFinite(v.value);

// Return { errors, warnings }, each a list of 'MNTxxx: text' strings. doc is a parsed JSON value.
function validate(doc) {
  if (!(doc instanceof Map)) return { errors: ['MNT002: the file must hold one JSON object'], warnings: [] };
  const errors = [];
  const warnings = [];
  const acc = doc.get('accessory');
  const accOk = typeof acc === 'string' && CHOICES.accessory.includes(acc);
  let required = Object.entries(COMMON);
  if (accOk) {
    required = required.concat(Object.entries(ACCESSORY_KEYS[acc]));
    const allowed = new Set([...required.map(([k]) => k), ...Object.keys(CHOICES)]);
    const other = new Set();
    for (const [a, keys] of Object.entries(ACCESSORY_KEYS)) {
      if (a !== acc) Object.keys(keys).filter((k) => !allowed.has(k)).forEach((k) => other.add(k));
    }
    for (const k of doc.keys()) {
      if (other.has(k)) errors.push(`MNT001: key '${k}' belongs to another accessory`);
      else if (!allowed.has(k)) errors.push(`MNT001: unknown key '${k}'`);
    }
  }
  for (const k of ['accessory', 'bolt_size']) {
    if (!doc.has(k)) errors.push(`MNT002: missing key '${k}'`);
    else if (!(typeof doc.get(k) === 'string' && CHOICES[k].includes(doc.get(k)))) {
      errors.push(`MNT005: '${k}' must be one of ${CHOICES[k].join(', ')}`);
    }
  }
  for (const [k, r] of required) {
    if (!doc.has(k)) errors.push(`MNT002: missing key '${k}'`);
    else if (!isNumber(doc.get(k))) errors.push(`MNT003: '${k}' must be a number`);
    else if (!(r.lo <= doc.get(k).value && doc.get(k).value <= r.hi)) {
      errors.push(`MNT004: '${k}' = ${doc.get(k).repr} is outside ${r.loText}..${r.hiText}`);
    }
  }
  if (errors.length) return { errors, warnings };
  const q = normalize(doc);
  const derived = derivedChecks(q);
  if (Math.min(...STD_TUBES.map((t) => Math.abs(q.tube_diameter - t))) > 0.5) {
    warnings.push('MNT016: tube diameter is not near a common size; measure your tube with a caliper');
  }
  return { errors: derived, warnings };
}

// Plain object with real numbers, from a valid document.
function normalize(doc) {
  const q = {};
  for (const [k, v] of doc) q[k] = v instanceof PyNum ? v.value : v;
  return q;
}

// Rules that need valid ranges (MNT010 to MNT015). Expects a normalized object.
function derivedChecks(p) {
  const errors = [];
  const b = BOLTS[p.bolt_size];
  const d = derive(p);
  if (p.clamp_width < b.head + 4) {
    errors.push(`MNT010: clamp_width ${g(p.clamp_width)} is under ${g(b.head + 4)} (bolt head overhangs the ear)`);
  }
  if (p.clamp_wall < b.hole / 2 + 2) {
    errors.push(`MNT011: clamp_wall ${g(p.clamp_wall)} is under ${g(b.hole / 2 + 2)} (wall around the bolt is under 2 mm)`);
  }
  if (p.accessory === 'cup' && p.cup_bottom_diameter > p.cup_top_diameter - 5) {
    errors.push('MNT012: cup_bottom_diameter must be at most cup_top_diameter - 5');
  }
  if (p.accessory === 'phone' && p.cradle_lip > p.device_width / 4) {
    errors.push('MNT013: cradle_lip covers too much of the screen (over device_width / 4)');
  }
  if (p.arm_length > 3 * d.Do) {
    errors.push(`MNT014: arm_length is too long for a plastic clamp; use ${fixed(3 * d.Do, 0)} mm or less`);
  }
  if (p.accessory === 'tablet' && p.arm_length > 60) {
    errors.push('MNT015: arm_length over 60 mm is not allowed for a tablet');
  }
  return errors;
}

// ---------- geometry ----------

function derive(p) {
  const b = BOLTS[p.bolt_size];
  const bore = p.tube_diameter + 2 * p.liner_allowance;
  const Do = bore + 2 * p.clamp_wall;
  return {
    bore,
    Do,
    R: Do / 2,
    Rb: bore / 2,
    ear_y: bore / 2 + b.hole / 2 + 2,
    ear_len: b.head + 6,
    nut_depth: 0.8 * b.size + 0.5,
    px: Do / 2 + p.arm_length - EMBED, // pivot x of the accessory
    pz: -p.clamp_width / 2,
  };
}

function cupDims(p) {
  const hw = p.holder_wall;
  return { r_top: p.cup_top_diameter / 2 + hw, r_bot: p.cup_bottom_diameter / 2 + hw, height: p.cup_depth + hw };
}

// Phone or tablet holder boxes [x0, x1, y0, y1, z0, z1] before the tilt.
function holderBoxes(p) {
  const wi = p.device_width + 1;
  const di = p.device_thickness + 1;
  const xf = 2 * WALL_T + di;
  const lip = p.cradle_lip;
  if (p.accessory === 'phone') {
    const h = p.cradle_height;
    const yo = wi / 2 + WALL_T;
    return [
      [0, WALL_T, -yo, yo, 0, h], [0, xf, wi / 2, yo, 0, h], [0, xf, -yo, -wi / 2, 0, h],
      [0, xf, -yo, yo, 0, WALL_T],
      [WALL_T + di, xf, wi / 2 - lip, wi / 2, 0, h], [WALL_T + di, xf, -wi / 2, -wi / 2 + lip, 0, h],
    ];
  }
  const yh = p.device_width / 4;
  const h = WALL_T + lip;
  return [[0, xf, -yh, yh, 0, WALL_T], [0, WALL_T, -yh, yh, 0, h], [WALL_T + di, xf, -yh, yh, 0, h]];
}

// Half of the accessory size along X, used for the load arm.
function halfDepth(p) {
  if (p.accessory === 'cup') return cupDims(p).r_top;
  return (2 * WALL_T + p.device_thickness + 1) / 2;
}

function tiltedCorners(box, tilt, px, pz) {
  const a = (tilt * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const [x0, x1, y0, y1, z0, z1] = box;
  const out = [];
  for (const x of [x0, x1]) {
    for (const y of [y0, y1]) {
      for (const z of [z0, z1]) out.push([px + x * c + z * s, y, pz - x * s + z * c]);
    }
  }
  return out;
}

function bounds(pts) {
  const axis = (i) => pts.map((q) => q[i]);
  return [[0, 1, 2].map((i) => Math.min(...axis(i))), [0, 1, 2].map((i) => Math.max(...axis(i)))];
}

// Expected bounding box [[xmin, ymin, zmin], [xmax, ymax, zmax]] of part 'a' or 'b'.
function expectedBbox(p, part) {
  const d = derive(p);
  const gap = p.clamp_gap / 2;
  const w2 = p.clamp_width / 2;
  const { R, ear_y: ey, ear_len: el } = d;
  const ringY = Math.sqrt(R * R - gap * gap);
  let pts;
  if (part === 'b') {
    pts = [[-R, -ringY, -w2], [-gap, ringY, w2]];
    for (const s of [-1, 1]) pts.push([-(gap + EAR_X), s * ey - el / 2, -w2], [-gap, s * ey + el / 2, w2]);
    return bounds(pts);
  }
  pts = [[gap, -ringY, -w2], [R, ringY, w2]];
  for (const s of [-1, 1]) pts.push([gap, s * ey - el / 2, -w2], [gap + EAR_X, s * ey + el / 2, w2]);
  pts.push([d.Rb, -ARM_T / 2, -w2], [R + p.arm_length, ARM_T / 2, w2]);
  if (p.accessory === 'cup') {
    const c = cupDims(p);
    pts.push([d.px, -c.r_top, w2 - c.height], [d.px + 2 * c.r_top, c.r_top, w2]);
  } else {
    pts.push([d.px, -ARM_T / 2, -w2], [d.px + GUSSET, ARM_T / 2, w2]);
    for (const box of holderBoxes(p)) pts.push(...tiltedCorners(box, p.tilt_angle, d.px, d.pz));
  }
  return bounds(pts);
}

// ---------- load moment ----------

// Moment in N*m at the tube axis for a mass in grams.
function loadMoment(p, massG) {
  const r = derive(p).Do / 2 + p.arm_length + halfDepth(p);
  return ((massG / 1000) * 9.81 * r) / 1000;
}

// ---------- OpenSCAD set file ----------

function presetFileData() {
  const sets = {};
  for (const [name, p] of Object.entries(PRESETS)) {
    sets[name] = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'string' ? v : g(v)]));
  }
  return { parameterSets: sets, fileFormatVersion: '1' };
}

module.exports = {
  BANNER, LOAD_TEXT, BOLTS, STD_TUBES, COMMON, ACCESSORY_KEYS, CHOICES, PRESETS,
  defaults, docFrom, validate, normalize, derivedChecks, derive, cupDims, holderBoxes, halfDepth,
  expectedBbox, loadMoment, presetFileData,
};
