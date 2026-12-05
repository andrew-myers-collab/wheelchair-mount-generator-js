'use strict';
// One test group per rule ID: fires and does not fire.
const test = require('node:test');
const assert = require('node:assert/strict');
const m = require('../src/mount');
const { parse } = require('../src/pyjson');

const cup = () => ({ ...m.PRESETS['CUP-22'] });
const phone = () => ({ ...m.PRESETS['PHONE-22'] });
const tablet = () => ({ ...m.PRESETS['TABLET-25'] });
const check = (obj) => m.validate(m.docFrom(obj));
const ids = (list) => list.map((s) => s.slice(0, 6));
const without = (obj, ...keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

test('every preset is valid', () => {
  for (const [name, p] of Object.entries(m.PRESETS)) assert.deepEqual(check(p).errors, [], name);
});

test('MNT001 fires for an unknown key and for a key of another accessory', () => {
  assert.deepEqual(check({ ...cup(), color: 1 }).errors, ["MNT001: unknown key 'color'"]);
  assert.deepEqual(check({ ...cup(), tilt_angle: 5 }).errors, ["MNT001: key 'tilt_angle' belongs to another accessory"]);
  assert.deepEqual(check({ ...tablet(), cradle_height: 80 }).errors, ["MNT001: key 'cradle_height' belongs to another accessory"]);
});

test('MNT001 does not fire when the accessory is invalid', () => {
  assert.deepEqual(ids(check({ ...cup(), accessory: 'tray', color: 1 }).errors), ['MNT005']);
});

test('MNT002 fires for a missing key and for a non-object file', () => {
  assert.deepEqual(check(without(cup(), 'arm_length')).errors, ["MNT002: missing key 'arm_length'"]);
  assert.deepEqual(check(without(cup(), 'bolt_size')).errors, ["MNT002: missing key 'bolt_size'"]);
  assert.deepEqual(m.validate([1]).errors, ['MNT002: the file must hold one JSON object']);
  assert.deepEqual(m.validate(null).errors, ['MNT002: the file must hold one JSON object']);
});

test('MNT003 fires for a string, a bool, a null and a non-finite number', () => {
  const doc = parse('{"clamp_width": "25", "clamp_wall": true, "clamp_gap": null, "arm_length": NaN, "liner_allowance": Infinity}');
  const base = m.docFrom(without(cup(), 'clamp_width', 'clamp_wall', 'clamp_gap', 'arm_length', 'liner_allowance'));
  for (const [k, v] of doc) base.set(k, v);
  const errs = m.validate(base).errors.filter((e) => e.startsWith('MNT003'));
  assert.equal(errs.length, 5);
});

test('MNT003 does not fire for an integer or a float', () => {
  assert.deepEqual(check({ ...cup(), clamp_width: 30, clamp_gap: 2.5 }).errors, []);
});

test('MNT004 fires outside the range and prints the limits as written', () => {
  assert.deepEqual(check({ ...cup(), tube_diameter: 14.9 }).errors, ["MNT004: 'tube_diameter' = 14.9 is outside 15.0..35.0"]);
  assert.deepEqual(check({ ...cup(), liner_allowance: 3.1 }).errors, ["MNT004: 'liner_allowance' = 3.1 is outside 0.0..3.0"]);
  assert.deepEqual(check({ ...cup(), holder_wall: 5.5 }).errors, ["MNT004: 'holder_wall' = 5.5 is outside 2.0..5.0"]);
  assert.deepEqual(check({ ...cup(), clamp_width: 41 }).errors, ["MNT004: 'clamp_width' = 41 is outside 15..40"]);
});

test('MNT004 does not fire at the range limits', () => {
  assert.deepEqual(check({ ...cup(), clamp_width: 15, clamp_wall: 8, tube_diameter: 35 }).errors, []);
  assert.deepEqual(check({ ...cup(), clamp_width: 40, clamp_wall: 4.2, tube_diameter: 15, bolt_size: 'M4' }).errors, []);
});

test('MNT004 keeps the int or float form of the file value', () => {
  const doc = parse('{"arm_length": 140.0}');
  const base = m.docFrom(without(cup(), 'arm_length'));
  base.set('arm_length', doc.get('arm_length'));
  assert.deepEqual(m.validate(base).errors, ["MNT004: 'arm_length' = 140.0 is outside 0..120"]);
});

test('MNT005 fires for a bad bolt size and a bad accessory', () => {
  assert.deepEqual(check({ ...cup(), bolt_size: 'M8' }).errors, ["MNT005: 'bolt_size' must be one of M4, M5, M6"]);
  assert.deepEqual(check({ ...cup(), accessory: 'tray' }).errors, ["MNT005: 'accessory' must be one of phone, cup, tablet"]);
  assert.deepEqual(check({ ...cup(), bolt_size: 5 }).errors, ["MNT005: 'bolt_size' must be one of M4, M5, M6"]);
});

test('range errors stop the derived rules', () => {
  const r = check({ ...cup(), clamp_width: 12, cup_bottom_diameter: 90, cup_top_diameter: 55 });
  assert.deepEqual(ids(r.errors), ['MNT004']);
});

test('MNT010 fires when called directly and does not fire at the limit', () => {
  const p = m.normalize(m.docFrom({ ...cup(), clamp_width: 12 }));
  assert.deepEqual(m.derivedChecks(p), ['MNT010: clamp_width 12 is under 12.5 (bolt head overhangs the ear)']);
  assert.deepEqual(m.derivedChecks({ ...p, clamp_width: 12.5 }), []);
});

test('MNT010 cannot fire through validate with the documented ranges', () => {
  for (const bolt of m.CHOICES.bolt_size) {
    for (const w of [15, 40]) assert.ok(!ids(check({ ...cup(), bolt_size: bolt, clamp_width: w }).errors).includes('MNT010'));
  }
});

test('MNT011 fires under hole / 2 + 2', () => {
  assert.deepEqual(check({ ...cup(), clamp_wall: 4, bolt_size: 'M6' }).errors,
    ['MNT011: clamp_wall 4 is under 5.2 (wall around the bolt is under 2 mm)']);
  assert.deepEqual(check({ ...cup(), clamp_wall: 4.5, bolt_size: 'M4' }).errors, []);
});

test('MNT011 does not fire at the limit', () => {
  assert.deepEqual(check({ ...cup(), clamp_wall: 5.2, bolt_size: 'M6' }).errors, []);
});

test('MNT012 fires only for a cup and not at top - 5', () => {
  assert.deepEqual(check({ ...cup(), cup_top_diameter: 60, cup_bottom_diameter: 58 }).errors,
    ['MNT012: cup_bottom_diameter must be at most cup_top_diameter - 5']);
  assert.deepEqual(check({ ...cup(), cup_top_diameter: 70, cup_bottom_diameter: 65 }).errors, []);
});

test('MNT013 fires only for a phone and not at device_width / 4', () => {
  assert.deepEqual(check({ ...phone(), device_width: 55, cradle_lip: 14 }).errors,
    ['MNT013: cradle_lip covers too much of the screen (over device_width / 4)']);
  assert.deepEqual(check({ ...phone(), device_width: 55, cradle_lip: 13.75 }).errors, []);
  assert.deepEqual(check({ ...tablet(), device_width: 140, cradle_lip: 15 }).errors, []);
});

test('MNT014 fires over 3 * clamp OD and rounds the advice half to even', () => {
  assert.deepEqual(check({ ...cup(), tube_diameter: 19, liner_allowance: 0, clamp_wall: 4.5, bolt_size: 'M4', arm_length: 90 }).errors,
    ['MNT014: arm_length is too long for a plastic clamp; use 84 mm or less']);
  const tie = check({ ...cup(), tube_diameter: 15.5, liner_allowance: 0, clamp_wall: 3, arm_length: 65 }).errors;
  assert.ok(tie.includes('MNT014: arm_length is too long for a plastic clamp; use 64 mm or less'));
});

test('MNT014 does not fire at the limit', () => {
  assert.deepEqual(check({ ...cup(), tube_diameter: 15.5, liner_allowance: 0, clamp_wall: 4.7, arm_length: 64.5 + 2 * 0 }).errors
    .filter((e) => e.startsWith('MNT014')), []);
});

test('MNT015 fires for a tablet over 60 mm and not at 60 mm', () => {
  assert.deepEqual(check({ ...tablet(), arm_length: 61 }).errors, ['MNT015: arm_length over 60 mm is not allowed for a tablet']);
  assert.deepEqual(check({ ...tablet(), arm_length: 60 }).errors, []);
  assert.deepEqual(check({ ...cup(), arm_length: 61 }).errors, []);
});

test('MNT016 warns when no common tube size is within 0.5 mm', () => {
  const warn = check({ ...cup(), tube_diameter: 24 });
  assert.deepEqual(warn.errors, []);
  assert.deepEqual(ids(warn.warnings), ['MNT016']);
});

test('MNT016 does not warn at 0.5 mm from a common size', () => {
  assert.deepEqual(check({ ...cup(), tube_diameter: 22.7 }).warnings, []);
  assert.deepEqual(check({ ...cup(), tube_diameter: 22.2 }).warnings, []);
});

test('load moment follows M = m * 9.81 * r / 1000', () => {
  const p = m.normalize(m.docFrom(m.PRESETS['CUP-22']));
  const r = 34.2 / 2 + 40 + (85 / 2 + 2.4);
  assert.ok(Math.abs(m.loadMoment(p, 400) - 0.4 * 9.81 * r / 1000) < 1e-12);
});

test('the preset file data has the set format "1" and string values', () => {
  const d = m.presetFileData();
  assert.equal(d.fileFormatVersion, '1');
  assert.equal(Object.keys(d.parameterSets).length, 6);
  assert.equal(d.parameterSets['CUP-22'].tube_diameter, '22.2');
  assert.equal(d.parameterSets['CUP-22'].clamp_width, '25');
});
