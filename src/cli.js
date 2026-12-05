'use strict';
// Command line of the mount generator: check, presets, load, demo.
// Exit codes: 0 OK, 1 validation failed, 2 usage error, unknown preset or unreadable file.
const fs = require('node:fs');
const path = require('node:path');
const m = require('./mount');
const { fixed, g, parseFloatArg } = require('./pyfmt');
const { parse } = require('./pyjson');

const ROOT = path.resolve(__dirname, '..');
const USAGE = `usage: cli.js [-h] {check,presets,load,demo} ...

Wheelchair mount generator (not load tested).

commands:
  check FILE                  validate a JSON file
  presets                     validate presets and write the OpenSCAD set file
  load PRESET --mass-g GRAMS  print the moment at the tube axis
  demo                        check the sample files and print one load example
`;

class UsageError extends Error {}

const isOption = (t) => t.startsWith('-') && t !== '-' && !/^-(\d+|\d*\.\d+)$/.test(t);

// Read a JSON settings file. Returns the parsed document or throws an Error with a reason.
function readDoc(file) {
  const bytes = fs.readFileSync(file);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return parse(text);
}

function cmdCheck(file, io) {
  let doc;
  try {
    doc = readDoc(file);
  } catch (e) {
    io.err(`cannot read ${file}: ${e.message}\n`);
    return 2;
  }
  const { errors, warnings } = m.validate(doc);
  errors.forEach((e) => io.out(`${e}\n`));
  if (errors.length) return 1;
  const q = m.normalize(doc);
  const d = m.derive(q);
  io.out('OK\n');
  io.out(`bore ${fixed(d.bore, 1)} mm, clamp OD ${fixed(d.Do, 1)} mm, arm ${g(q.arm_length)} mm\n`);
  io.out(`bolt ${q.bolt_size}: ear center y = +-${fixed(d.ear_y, 2)} mm, nut trap depth ${fixed(d.nut_depth, 1)} mm\n`);
  warnings.forEach((w) => io.out(`${w}\n`));
  return 0;
}

function cmdPresets(io) {
  io.out(`${m.BANNER}\n`);
  for (const [name, p] of Object.entries(m.PRESETS)) {
    const { errors } = m.validate(m.docFrom(p));
    if (errors.length) {
      io.out(`${name}: ${errors.join('; ')}\n`);
      return 1;
    }
  }
  const target = path.join(ROOT, 'presets', 'mount_presets.json');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(m.presetFileData(), null, 2)}\n`);
  io.out(`Wrote presets/mount_presets.json (${Object.keys(m.PRESETS).length} synthetic presets, all valid)\n`);
  for (const [name, p] of Object.entries(m.PRESETS)) {
    const d = m.derive(p);
    io.out(`  ${name}: bore ${fixed(d.bore, 1)} mm, clamp OD ${fixed(d.Do, 1)} mm, arm ${g(p.arm_length)} mm\n`);
  }
  return 0;
}

function loadLine(preset, massG) {
  const moment = m.loadMoment(m.PRESETS[preset], massG);
  return `${preset} with ${g(massG)} g: moment ${fixed(moment, 2)} N*m at the tube axis. ${m.LOAD_TEXT}\n`;
}

function cmdLoad(preset, massG, io) {
  io.out(`${m.BANNER}\n`);
  if (!Object.hasOwn(m.PRESETS, preset)) {
    io.err(`unknown preset ${preset}\n`);
    return 2;
  }
  if (!(massG > 0)) {
    io.err('--mass-g must be above zero\n');
    return 2;
  }
  io.out(loadLine(preset, massG));
  return 0;
}

// The first rule that each sample file must give. MNT010 stops at MNT004 (see Limits in the README).
const DEMO_EXPECT = { MNT010: 'MNT004', MNT011: 'MNT011', MNT012: 'MNT012', MNT013: 'MNT013', MNT014: 'MNT014', MNT015: 'MNT015' };

function cmdDemo(io) {
  io.out(`${m.BANNER}\n`);
  let good = 0;
  const files = [['samples/my_cup.json', null]];
  for (const id of [...Object.keys(DEMO_EXPECT), 'MNT016']) files.push([`samples/invalid/${id}.json`, id]);
  for (const [rel, id] of files) {
    const { errors, warnings } = m.validate(readDoc(path.join(ROOT, rel)));
    const first = errors[0] || warnings[0] || 'OK';
    const expected = id === null ? 'OK' : (DEMO_EXPECT[id] || id);
    const hit = id === null ? first === 'OK' : first.startsWith(`${expected}:`);
    if (hit) good += 1;
    io.out(`  ${rel}: ${first}${errors.length ? '' : ' (exit 0)'}\n`);
  }
  io.out(`${loadLine('CUP-22', 400)}`);
  io.out(`Demo result: ${good} of ${files.length} sample files gave the expected result.\n`);
  return good === files.length ? 0 : 1;
}

// Parse the arguments like the Python argparse of the original. Returns { cmd, ...values }.
function parseArgs(argv) {
  if (!argv.length) throw new UsageError('a command is required');
  if (argv[0] === '-h' || argv[0] === '--help') return { cmd: 'help' };
  const cmd = argv[0];
  if (!['check', 'presets', 'load', 'demo'].includes(cmd)) throw new UsageError(`invalid choice: '${cmd}'`);
  const rest = argv.slice(1);
  const positional = [];
  let massG = null;
  for (let i = 0; i < rest.length; i += 1) {
    const t = rest[i];
    if (t === '--') { positional.push(...rest.slice(i + 1)); break; }
    if (!isOption(t)) { positional.push(t); continue; }
    const [name, ...eq] = t.split('=');
    if (name.length > 2 && '--help'.startsWith(name)) return { cmd: 'help' };
    if (t === '-h') return { cmd: 'help' };
    if (cmd === 'load' && name.length > 2 && '--mass-g'.startsWith(name)) {
      let raw = eq.length ? eq.join('=') : rest[i + 1];
      if (!eq.length) {
        if (raw === undefined || isOption(raw)) throw new UsageError('--mass-g expects one argument');
        i += 1;
      }
      massG = parseFloatArg(raw);
      if (massG === null) throw new UsageError(`invalid float value: '${raw}'`);
      continue;
    }
    throw new UsageError(`unrecognized arguments: ${t}`);
  }
  const want = { check: 1, presets: 0, load: 1, demo: 0 }[cmd];
  if (positional.length !== want) throw new UsageError('wrong number of arguments');
  if (cmd === 'load' && massG === null) throw new UsageError('--mass-g is required');
  return { cmd, positional, massG };
}

// Run one command line. io = { out(text), err(text) }. Returns the exit code.
function main(argv, io) {
  let a;
  try {
    a = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    io.err(`${USAGE}cli.js: error: ${e.message}\n`);
    return 2;
  }
  if (a.cmd === 'help') { io.out(USAGE); return 0; }
  if (a.cmd === 'check') return cmdCheck(a.positional[0], io);
  if (a.cmd === 'presets') return cmdPresets(io);
  if (a.cmd === 'load') return cmdLoad(a.positional[0], a.massG, io);
  return cmdDemo(io);
}

module.exports = { main, parseArgs, readDoc };
