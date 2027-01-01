'use strict';
/* Pure deterministic engine for Redpacket Bangbang.
 * No I/O, no host globals (require/process/Buffer/Date/fetch), no dependencies.
 * Every exported function maps in-memory inputs to in-memory outputs only.
 * Engineering evidence only: unlocksNoGate=true, not a ranking/payout/gate proof.
 */

const GATES = Object.freeze({
  publicLaunchAllowed: false,
  productionReadinessGate: 'blocked',
  productionCollectionEnabled: false,
  qualityScoreIsGate: false,
  standardsMatrixIsGate: false,
  realVendorPayoutReceiptsNow: 0,
  assistantRevenueGenerated: 0,
  externallyCertified: false,
  ownerEvidenceCompleted: 0,
  unlocksNoGate: true
});

const BOARD_SPEC = Object.freeze({
  main: Object.freeze(['全球Top100', '国内Top100', '资讯Top100']),
  reserve: Object.freeze(['备用 1', '备用 2', '备用 3']),
  industrySuffix: '（用户选择行业）',
  reserveActiveByDefault: false,
  reserveRequiresOwnerAuthorized: true
});

const CHANNELS = Object.freeze(['A', 'B', 'C']);
const MAX_ROWS = 100;
const K = Object.freeze([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function utf8Bytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i += 1) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < str.length) {
      const lo = str.charCodeAt(i + 1);
      if (lo >= 0xDC00 && lo <= 0xDFFF) {
        cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
        i += 1;
      }
    }
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xC0 | (cp >> 6), 0x80 | (cp & 0x3F));
    else if (cp < 0x10000) out.push(0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
    else out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F),
      0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
  }
  return out;
}

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n));
}

function compress(state, block) {
  const w = [];
  for (let i = 0; i < 16; i += 1) {
    w.push(((block[i * 4] << 24) | (block[i * 4 + 1] << 16) |
      (block[i * 4 + 2] << 8) | block[i * 4 + 3]) >>> 0);
  }
  for (let i = 16; i < 64; i += 1) {
    const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
    const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
    w.push((w[i - 16] + s0 + w[i - 7] + s1) >>> 0);
  }
  let a = state[0]; let b = state[1]; let c = state[2]; let d = state[3];
  let e = state[4]; let f = state[5]; let g = state[6]; let h = state[7];
  for (let i = 0; i < 64; i += 1) {
    const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
    const ch = (e & f) ^ (~e & g);
    const t1 = (h + s1 + ch + K[i] + w[i]) >>> 0;
    const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
    const maj = (a & b) ^ (a & c) ^ (b & c);
    const t2 = (s0 + maj) >>> 0;
    h = g; g = f; f = e; e = (d + t1) >>> 0;
    d = c; c = b; b = a; a = (t1 + t2) >>> 0;
  }
  return [(state[0] + a) >>> 0, (state[1] + b) >>> 0, (state[2] + c) >>> 0,
    (state[3] + d) >>> 0, (state[4] + e) >>> 0, (state[5] + f) >>> 0,
    (state[6] + g) >>> 0, (state[7] + h) >>> 0];
}

function padBlocks(bytes) {
  const padded = bytes.slice();
  padded.push(0x80);
  while (padded.length % 64 !== 56) padded.push(0);
  const bits = bytes.length * 8;
  const hi = Math.floor(bits / 4294967296);
  const lo = bits >>> 0;
  for (let i = 3; i >= 0; i -= 1) padded.push((hi >>> (i * 8)) & 0xFF);
  for (let i = 3; i >= 0; i -= 1) padded.push((lo >>> (i * 8)) & 0xFF);
  return padded;
}

function sha256Words(bytes) {
  const padded = padBlocks(bytes);
  let state = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  for (let off = 0; off < padded.length; off += 64) {
    state = compress(state, padded.slice(off, off + 64));
  }
  return state;
}

function hexOfWords(words) {
  let out = '';
  for (let i = 0; i < words.length; i += 1) {
    out += ('00000000' + words[i].toString(16)).slice(-8);
  }
  return out;
}

function sha256Hex(message) {
  return hexOfWords(sha256Words(utf8Bytes(String(message))));
}

function wordsToBytes(words) {
  const out = [];
  for (let i = 0; i < words.length; i += 1) {
    out.push((words[i] >>> 24) & 0xFF, (words[i] >>> 16) & 0xFF,
      (words[i] >>> 8) & 0xFF, words[i] & 0xFF);
  }
  return out;
}

function hmacSha256Hex(key, message) {
  let kb = utf8Bytes(String(key));
  if (kb.length > 64) kb = wordsToBytes(sha256Words(kb));
  while (kb.length < 64) kb.push(0);
  const ipad = []; const opad = [];
  for (let i = 0; i < 64; i += 1) {
    ipad.push(kb[i] ^ 0x36);
    opad.push(kb[i] ^ 0x5C);
  }
  const inner = utf8Bytes(String(message));
  return hexOfWords(sha256Words(opad.concat(wordsToBytes(sha256Words(ipad.concat(inner))))));
}

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    const items = [];
    for (let i = 0; i < value.length; i += 1) items.push(canonicalJson(value[i]));
    return '[' + items.join(',') + ']';
  }
  const keys = [];
  for (const key in value) {
    if (Object.prototype.hasOwnProperty.call(value, key)) keys.push(key);
  }
  keys.sort();
  const pairs = [];
  for (let i = 0; i < keys.length; i += 1) {
    pairs.push(JSON.stringify(keys[i]) + ':' + canonicalJson(value[keys[i]]));
  }
  return '{' + pairs.join(',') + '}';
}

function requireNonEmptyString(value, label) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) {
    throw new Error(label + ': expected non-empty string <= 64 chars');
  }
  return value;
}

function rankByMarketCap(rows, limit) {
  if (!Array.isArray(rows)) throw new Error('rows must be an array');
  const top = Math.min(MAX_ROWS, Math.max(1, limit === undefined ? MAX_ROWS : Number(limit)));
  const clean = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const cap = Number(row && row.marketCap);
    if (!row || !Number.isFinite(cap) || cap < 0) {
      throw new Error('invalid row at index ' + i + ': marketCap must be finite >= 0');
    }
    clean.push({id: requireNonEmptyString(row.id, 'row.id'),
      name: requireNonEmptyString(row.name, 'row.name'),
      marketCap: cap, industry: row.industry === undefined ? '' : String(row.industry)});
  }
  clean.sort((a, b) => (b.marketCap - a.marketCap) || (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)));
  const ranked = clean.slice(0, top).map((row, idx) => ({
    rank: idx + 1, id: row.id, name: row.name,
    marketCap: row.marketCap, industry: row.industry
  }));
  return {
    rows: ranked,
    count: ranked.length,
    inputCount: clean.length,
    requiresUserImport: true,
    isObjectiveTop100: false,
    rankSignalAffectsObjectiveTop100: false,
    honestBoundary: Object.assign({}, GATES)
  };
}

function blindCommitments(channels, salt) {
  if (!Array.isArray(channels)) throw new Error('channels must be an array');
  const key = requireNonEmptyString(salt, 'salt');
  const out = [];
  for (let i = 0; i < channels.length; i += 1) {
    const ch = channels[i];
    if (!ch || CHANNELS.indexOf(ch.channel) < 0) {
      throw new Error('invalid channel at index ' + i);
    }
    out.push({channel: ch.channel,
      commitment: hmacSha256Hex(key, canonicalJson(ch.payload === undefined ? null : ch.payload))});
  }
  return {
    commitments: out,
    statisticsOnly: true,
    isSortProof: false,
    isPayoutProof: false,
    isGateProof: false,
    honestBoundary: Object.assign({}, GATES)
  };
}

function aggregateSlots(slots) {
  if (!Array.isArray(slots)) throw new Error('slots must be an array');
  const totals = {A: 0, B: 0, C: 0};
  const seen = {};
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    if (!slot || !Number.isInteger(slot.slot) || slot.slot < 0 || slot.slot > 8759) {
      throw new Error('invalid slot index at ' + i);
    }
    if (seen[slot.slot]) throw new Error('duplicate slot ' + slot.slot);
    seen[slot.slot] = true;
    for (let c = 0; c < CHANNELS.length; c += 1) {
      const ch = CHANNELS[c];
      const n = Number(slot.counts && slot.counts[ch]);
      if (!Number.isInteger(n) || n < 0 || n > 1000000) {
        throw new Error('invalid count for channel ' + ch + ' at slot ' + slot.slot);
      }
      totals[ch] += n;
    }
  }
  return {
    slotCount: slots.length,
    channelTotals: totals,
    totalEvents: totals.A + totals.B + totals.C,
    rankKeyProhibited: true,
    statisticsOnly: true,
    honestBoundary: Object.assign({}, GATES)
  };
}

function boardSpec(industry) {
  const name = requireNonEmptyString(industry, 'industry');
  return {
    industry: name,
    main: BOARD_SPEC.main.map((n) => n + BOARD_SPEC.industrySuffix),
    reserve: BOARD_SPEC.reserve.slice(),
    reserveActiveByDefault: BOARD_SPEC.reserveActiveByDefault,
    reserveRequiresOwnerAuthorized: BOARD_SPEC.reserveRequiresOwnerAuthorized,
    honestBoundary: Object.assign({}, GATES)
  };
}

function honestStatus() {
  return Object.assign({}, GATES);
}

function verifyBoundary(candidate) {
  const actual = candidate && candidate.honestBoundary ? candidate.honestBoundary : candidate;
  const mismatches = [];
  const keys = Object.keys(GATES).sort();
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!actual || actual[key] !== GATES[key]) mismatches.push(key);
  }
  return {ok: mismatches.length === 0, mismatches: mismatches,
    unlocksNoGate: true};
}

module.exports = Object.freeze({
  GATES: GATES,
  BOARD_SPEC: BOARD_SPEC,
  CHANNELS: CHANNELS,
  MAX_ROWS: MAX_ROWS,
  utf8Bytes: utf8Bytes,
  sha256Hex: sha256Hex,
  hmacSha256Hex: hmacSha256Hex,
  canonicalJson: canonicalJson,
  rankByMarketCap: rankByMarketCap,
  blindCommitments: blindCommitments,
  aggregateSlots: aggregateSlots,
  boardSpec: boardSpec,
  honestStatus: honestStatus,
  verifyBoundary: verifyBoundary
});
