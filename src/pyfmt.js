'use strict';
// Python-compatible number formatting: f"{x:.Nf}", f"{x:g}" and repr(float).
// JavaScript toFixed rounds exact ties up. Python rounds them to even. These helpers use exact math.

const view = new DataView(new ArrayBuffer(8));

// Split a finite double into BigInt mantissa m and exponent e, so that x = m * 2^e.
function decompose(x) {
  view.setFloat64(0, x);
  const hi = view.getUint32(0);
  const lo = view.getUint32(4);
  const expBits = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e;
  if (expBits === 0) {
    e = -1074;
  } else {
    m |= 1n << 52n;
    e = expBits - 1075;
  }
  return { m: (hi >>> 31) ? -m : m, e };
}

// Round |x| * 10^s to an integer, ties to even. Returns a BigInt (sign dropped).
function scaledRound(x, s) {
  let { m, e } = decompose(x);
  if (m < 0n) m = -m;
  let num = m;
  let den = 1n;
  if (s >= 0) num *= 10n ** BigInt(s); else den *= 10n ** BigInt(-s);
  if (e >= 0) num *= 2n ** BigInt(e); else den *= 2n ** BigInt(-e);
  let q = num / den;
  const twice = 2n * (num % den);
  if (twice > den || (twice === den && (q & 1n) === 1n)) q += 1n;
  return q;
}

function special(x) {
  if (Number.isNaN(x)) return 'nan';
  if (x === Infinity) return 'inf';
  if (x === -Infinity) return '-inf';
  return null;
}

const isNeg = (x) => x < 0 || Object.is(x, -0);

// Same as Python f"{x:.{digits}f}".
function fixed(x, digits) {
  const sp = special(x);
  if (sp) return sp;
  let s = scaledRound(x, digits).toString();
  if (digits > 0) {
    s = s.padStart(digits + 1, '0');
    s = `${s.slice(0, -digits)}.${s.slice(-digits)}`;
  }
  return (isNeg(x) ? '-' : '') + s;
}

// Same as Python f"{x:g}" (six significant digits).
function g(x) {
  const sp = special(x);
  if (sp) return sp;
  const sign = isNeg(x) ? '-' : '';
  if (x === 0) return `${sign}0`;
  const P = 6;
  let e10 = Number(Math.abs(x).toExponential().split('e')[1]);
  let n = scaledRound(x, P - 1 - e10);
  if (n >= 10n ** BigInt(P)) {
    e10 += 1;
    n = scaledRound(x, P - 1 - e10);
  }
  let digits = n.toString();
  if (e10 < -4 || e10 >= P) {
    digits = digits.replace(/0+$/, '');
    const mant = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
    const ae = Math.abs(e10);
    return `${sign}${mant}e${e10 < 0 ? '-' : '+'}${ae < 10 ? '0' : ''}${ae}`;
  }
  let out;
  if (e10 >= 0) {
    out = digits.slice(0, e10 + 1);
    if (digits.length > e10 + 1) out += `.${digits.slice(e10 + 1)}`;
  } else {
    out = `0.${'0'.repeat(-e10 - 1)}${digits}`;
  }
  if (out.includes('.')) out = out.replace(/0+$/, '').replace(/\.$/, '');
  return sign + out;
}

// Same as Python repr(float).
function floatRepr(x) {
  const sp = special(x);
  if (sp) return sp;
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const [mant, exp] = Math.abs(x).toExponential().split('e');
  const e10 = Number(exp);
  const digits = mant.replace('.', '');
  const sign = x < 0 ? '-' : '';
  if (e10 < -4 || e10 >= 16) {
    const m = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
    const ae = Math.abs(e10);
    return `${sign}${m}e${e10 < 0 ? '-' : '+'}${ae < 10 ? '0' : ''}${ae}`;
  }
  if (e10 >= 0) {
    if (digits.length <= e10 + 1) return `${sign}${digits.padEnd(e10 + 1, '0')}.0`;
    return `${sign}${digits.slice(0, e10 + 1)}.${digits.slice(e10 + 1)}`;
  }
  return `${sign}0.${'0'.repeat(-e10 - 1)}${digits}`;
}

// Same as Python float(text) for a command-line string. Returns null when Python would raise.
function parseFloatArg(text) {
  const t = text.trim();
  const digitRun = '\\d+(?:_\\d+)*';
  const num = new RegExp(`^[+-]?(?:${digitRun}(?:\\.(?:${digitRun})?)?|\\.${digitRun})(?:[eE][+-]?${digitRun})?$`);
  if (num.test(t)) return Number(t.replace(/_/g, ''));
  const word = /^([+-]?)(inf|infinity|nan)$/i.exec(t);
  if (word) {
    if (word[2].toLowerCase() === 'nan') return NaN;
    return word[1] === '-' ? -Infinity : Infinity;
  }
  return null;
}

module.exports = { fixed, g, floatRepr, parseFloatArg };
