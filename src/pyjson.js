'use strict';
// A small JSON parser that behaves like Python json.loads for the cases that the rules need:
// objects keep file order (Map), numbers remember if they were int or float literals,
// and NaN, Infinity and -Infinity are accepted.
const { floatRepr } = require('./pyfmt');

class PyNum {
  constructor(value, repr) {
    this.value = value; // JavaScript number
    this.repr = repr; // text that Python repr() gives for the same value
  }
}

function fromNumber(value) {
  return new PyNum(value, Number.isInteger(value) ? String(value) : floatRepr(value));
}

class JsonError extends Error {}

const WS = new Set([' ', '\t', '\n', '\r']);
const NUMBER = /-?(?:0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?/y;

function parse(text) {
  let i = 0;
  const fail = (msg) => { throw new JsonError(`${msg} at char ${i}`); };
  const skip = () => { while (i < text.length && WS.has(text[i])) i += 1; };

  function str() {
    i += 1; // opening quote
    let out = '';
    for (;;) {
      if (i >= text.length) fail('Unterminated string');
      const c = text[i];
      if (c === '"') { i += 1; return out; }
      if (c.charCodeAt(0) < 0x20) fail('Invalid control character');
      if (c !== '\\') { out += c; i += 1; continue; }
      const n = text[i + 1];
      const simple = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
      if (n in simple) { out += simple[n]; i += 2; continue; }
      if (n === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) {
        out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16));
        i += 6;
        continue;
      }
      fail('Invalid escape');
    }
  }

  function value() {
    skip();
    const c = text[i];
    if (c === '{') {
      i += 1;
      const map = new Map();
      skip();
      if (text[i] === '}') { i += 1; return map; }
      for (;;) {
        skip();
        if (text[i] !== '"') fail('Expecting property name');
        const key = str();
        skip();
        if (text[i] !== ':') fail("Expecting ':' delimiter");
        i += 1;
        map.set(key, value());
        skip();
        if (text[i] === ',') { i += 1; continue; }
        if (text[i] === '}') { i += 1; return map; }
        fail("Expecting ',' delimiter");
      }
    }
    if (c === '[') {
      i += 1;
      const arr = [];
      skip();
      if (text[i] === ']') { i += 1; return arr; }
      for (;;) {
        arr.push(value());
        skip();
        if (text[i] === ',') { i += 1; continue; }
        if (text[i] === ']') { i += 1; return arr; }
        fail("Expecting ',' delimiter");
      }
    }
    if (c === '"') return str();
    for (const [word, v] of [['true', true], ['false', false], ['null', null]]) {
      if (text.startsWith(word, i)) { i += word.length; return v; }
    }
    for (const [word, v] of [['NaN', NaN], ['Infinity', Infinity], ['-Infinity', -Infinity]]) {
      if (text.startsWith(word, i)) { i += word.length; return new PyNum(v, floatRepr(v)); }
    }
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(text);
    if (!m) fail('Expecting value');
    i += m[0].length;
    if (m[1] === undefined && m[2] === undefined) return new PyNum(Number(m[0]), BigInt(m[0]).toString());
    const v = Number(m[0]);
    return new PyNum(v, floatRepr(v));
  }

  const result = value();
  skip();
  if (i < text.length) fail('Extra data');
  return result;
}

module.exports = { parse, PyNum, fromNumber, JsonError };
