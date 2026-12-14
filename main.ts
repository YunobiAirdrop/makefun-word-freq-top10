// Top-10 word frequency: one byte pass, no per-occurrence strings.
// Words of up to 11 letters pack exactly into a base-27 integer (digits 1-26),
// left-aligned to 11 digits so numeric order is lexicographic order.
// Words up to 4 letters count in a direct array indexed by the packed key;
// 5-11 letters in an open-addressing typed-array hash table keyed by the
// packed integer (exact, so hash collisions of the word itself cannot merge
// distinct words); longer words in a Map keyed by the word string.
const fs = require('fs');
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
const buf = fs.readFileSync(inDir + '/' + name);
const n = buf.length;
const POW = [1, 27, 729, 19683, 531441, 14348907, 387420489, 10460353203,
  282429536481, 7625597484987, 205891132094649, 5559060566555523];
let cap = n > 200000 ? 65536 : 8192;
let mask = cap - 1;
let shift = n > 200000 ? 16 : 19;
let keys = new Float64Array(cap);
let cnts = new Int32Array(cap);
const dKeys = [];   // scaled packed keys of distinct 5-11 letter words
const dSlots = [];  // their table slots
const direct = new Int32Array(531441);
const dDirect = []; // key * 16 + len for distinct words up to 4 letters
let longMap = null;
let i = 0;
while (i < n) {
  let c = buf[i] - 97;
  if (c >>> 0 >= 26) { i++; continue; }
  const start = i;
  let key = c + 1;
  i++;
  while (i < n) {
    c = buf[i] - 97;
    if (c >>> 0 >= 26) break;
    key = key * 27 + c + 1;
    i++;
  }
  const len = i - start;
  if (len <= 4) {
    if (direct[key]++ === 0) dDirect.push(key * 16 + len);
  } else if (len <= 11) {
    const K = key * POW[11 - len];
    const h = Math.imul((K | 0) ^ Math.imul((K * 2.3283064365386963e-10) | 0, 0x9e3779b1), 2654435761);
    let s = (h >>> shift) & mask;
    for (;;) {
      const kk = keys[s];
      if (kk === K) { cnts[s]++; break; }
      if (kk === 0) {
        keys[s] = K;
        cnts[s] = 1;
        dKeys.push(K);
        dSlots.push(s);
        if (dKeys.length * 10 > cap * 7) {
          const oc = cnts;
          cap *= 2;
          mask = cap - 1;
          shift--;
          keys = new Float64Array(cap);
          cnts = new Int32Array(cap);
          for (let j = 0; j < dKeys.length; j++) {
            const K2 = dKeys[j];
            const h2 = Math.imul((K2 | 0) ^ Math.imul((K2 * 2.3283064365386963e-10) | 0, 0x9e3779b1), 2654435761);
            let s2 = (h2 >>> shift) & mask;
            while (keys[s2] !== 0) s2 = (s2 + 1) & mask;
            keys[s2] = K2;
            cnts[s2] = oc[dSlots[j]];
            dSlots[j] = s2;
          }
        }
        break;
      }
      s = (s + 1) & mask;
    }
  } else {
    const w = buf.toString('latin1', start, i);
    if (longMap === null) longMap = new Map();
    const v = longMap.get(w);
    longMap.set(w, v === undefined ? 1 : v + 1);
  }
}
function dec(K) {
  let s = '';
  for (let p = 10; p >= 0; p--) {
    const d = Math.floor(K / POW[p]);
    if (d === 0) break;
    s += String.fromCharCode(96 + d);
    K -= d * POW[p];
  }
  return s;
}
// Top 10 kept sorted: count descending, then word ascending. Packed keys
// compare numerically; a long word compares as a string against the decoded
// packed word.
const tC = [], tK = [], tS = [];
function consider(c, K, S) {
  const m = tC.length;
  if (m === 10) {
    const wc = tC[9];
    if (c < wc) return;
    if (c === wc) {
      if (S === null && tS[9] === null) {
        if (K >= tK[9]) return;
      } else {
        const w = S === null ? dec(K) : S;
        const ww = tS[9] === null ? dec(tK[9]) : tS[9];
        if (w >= ww) return;
        S = w;
      }
    }
  }
  let j = m < 10 ? m : 9;
  while (j > 0) {
    const pc = tC[j - 1];
    if (pc > c) break;
    if (pc === c) {
      if (S === null && tS[j - 1] === null) {
        if (tK[j - 1] < K) break;
      } else {
        const w = S === null ? dec(K) : S;
        const pw = tS[j - 1] === null ? dec(tK[j - 1]) : tS[j - 1];
        if (pw < w) break;
        S = w;
      }
    }
    tC[j] = pc;
    tK[j] = tK[j - 1];
    tS[j] = tS[j - 1];
    j--;
  }
  tC[j] = c;
  tK[j] = K;
  tS[j] = S;
}
for (let j = 0; j < dDirect.length; j++) {
  const v = dDirect[j];
  const key = (v / 16) | 0;
  const c = direct[key];
  if (tC.length === 10 && c < tC[9]) continue;
  consider(c, key * POW[11 - (v % 16)], null);
}
for (let j = 0; j < dKeys.length; j++) {
  const c = cnts[dSlots[j]];
  if (tC.length === 10 && c < tC[9]) continue;
  consider(c, dKeys[j], null);
}
if (longMap !== null) {
  for (const [w, c] of longMap) consider(c, 0, w);
}
let out = '';
for (let j = 0; j < tC.length; j++) {
  out += (tS[j] === null ? dec(tK[j]) : tS[j]) + ' ' + tC[j] + '\n';
}
fs.writeFileSync(outDir + '/' + name.slice(0, name.length - 3) + '.out', out);
process.exit(0);
