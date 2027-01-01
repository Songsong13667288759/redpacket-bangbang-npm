'use strict';
/* Lightweight CLI: argument parsing and presentation only.
 * No I/O, no host globals, no filesystem, no network, no process control.
 * All side effects pass through caller-injected stdout/stderr/exit sinks.
 */

const COMMANDS = Object.freeze(['status', 'boards', 'rank', 'commit', 'slots', 'help']);
const FOOTER = '本地离线准备件 · 非排序/支付/门禁证明 · unlocksNoGate=true';

const USAGE = [
  'redpacket-bangbang <command> [options]',
  'commands: status | boards | rank | commit | slots | help',
  'options: --industry <name>  --limit <1..100>  --json  --pretty  --version  --help',
  'input is supplied by the host adapter; this CLI never reads files or network.'
].join('\n');

function parseArgs(argv) {
  if (!Array.isArray(argv)) throw new Error('argv must be an array of strings');
  const parsed = {command: 'help', options: {industry: '', limit: 100, json: false,
    pretty: false, version: false}, help: false, version: false, error: ''};
  let i = 0;
  if (i < argv.length && typeof argv[i] === 'string' && argv[i].charAt(0) !== '-') {
    parsed.command = argv[i];
    i += 1;
  }
  for (; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { parsed.help = true; continue; }
    if (arg === '--version') { parsed.version = true; continue; }
    if (arg === '--json') { parsed.options.json = true; continue; }
    if (arg === '--pretty') { parsed.options.pretty = true; continue; }
    if (arg === '--industry' || arg === '--limit') {
      const value = argv[i + 1];
      if (typeof value !== 'string' || value.length === 0 || value.charAt(0) === '-') {
        parsed.error = 'missing value for ' + arg;
        return parsed;
      }
      i += 1;
      if (arg === '--industry') parsed.options.industry = value;
      else parsed.options.limit = Number(value);
      continue;
    }
    parsed.error = 'unknown argument: ' + arg;
    return parsed;
  }
  if (COMMANDS.indexOf(parsed.command) < 0) {
    parsed.error = 'unknown command: ' + parsed.command;
  }
  if (!Number.isInteger(parsed.options.limit) || parsed.options.limit < 1 || parsed.options.limit > 100) {
    parsed.error = 'limit must be an integer between 1 and 100';
  }
  return parsed;
}

function humanLines(command, result) {
  const lines = ['command: ' + command];
  if (command === 'status') {
    const keys = Object.keys(result).sort();
    for (let i = 0; i < keys.length; i += 1) {
      lines.push('  ' + keys[i] + ' = ' + String(result[keys[i]]));
    }
  } else if (command === 'boards') {
    lines.push('  industry: ' + result.industry);
    lines.push('  main: ' + result.main.join(' | '));
    lines.push('  reserve: ' + result.reserve.join(' | ') + ' (inactive by default)');
  } else if (command === 'rank') {
    lines.push('  inputCount: ' + String(result.inputCount) + ', ranked: ' + String(result.count));
    for (let i = 0; i < result.rows.length; i += 1) {
      const r = result.rows[i];
      lines.push('  #' + r.rank + ' ' + r.id + ' ' + r.name + ' ' + String(r.marketCap));
    }
  } else if (command === 'commit') {
    for (let i = 0; i < result.commitments.length; i += 1) {
      const c = result.commitments[i];
      lines.push('  channel ' + c.channel + ': ' + c.commitment);
    }
    lines.push('  statisticsOnly=true; isSortProof=false; isPayoutProof=false; isGateProof=false');
  } else if (command === 'slots') {
    lines.push('  slots: ' + String(result.slotCount) + ', totalEvents: ' + String(result.totalEvents));
    lines.push('  A=' + result.channelTotals.A + ' B=' + result.channelTotals.B + ' C=' + result.channelTotals.C);
    lines.push('  rankKeyProhibited=true');
  }
  lines.push(FOOTER);
  return lines.join('\n');
}

function formatResult(command, result, options) {
  if (options && options.json) return result.canonical;
  return humanLines(command, result.payload);
}

function computeResult(parsed, engine, input, version) {
  const opts = parsed.options;
  if (parsed.version) {
    const payload = {version: version, honestBoundary: engine.honestStatus()};
    return {payload: payload, canonical: engine.canonicalJson(payload)};
  }
  const data = input || {};
  let payload;
  if (parsed.command === 'status') payload = engine.honestStatus();
  else if (parsed.command === 'boards') {
    if (!opts.industry) throw new Error('--industry is required for boards');
    payload = engine.boardSpec(opts.industry);
  } else if (parsed.command === 'rank') {
    if (!Array.isArray(data.rows)) throw new Error('input.rows is required for rank');
    payload = engine.rankByMarketCap(data.rows, opts.limit);
  } else if (parsed.command === 'commit') {
    if (!Array.isArray(data.channels) || !data.salt) {
      throw new Error('input.channels and input.salt are required for commit');
    }
    payload = engine.blindCommitments(data.channels, data.salt);
  } else if (parsed.command === 'slots') {
    if (!Array.isArray(data.slots)) throw new Error('input.slots is required for slots');
    payload = engine.aggregateSlots(data.slots);
  } else payload = {usage: USAGE, honestBoundary: engine.honestStatus()};
  return {payload: payload, canonical: engine.canonicalJson(payload)};
}

function runCli(spec) {
  if (!spec || typeof spec.stdout !== 'function') {
    throw new Error('stdout sink is required; CLI performs no direct I/O');
  }
  if (!spec.engine || typeof spec.engine.canonicalJson !== 'function') {
    throw new Error('injected engine is required');
  }
  const parsed = parseArgs(spec.argv || []);
  if (parsed.help) {
    spec.stdout(USAGE + '\n');
    return 0;
  }
  if (parsed.error) {
    if (typeof spec.stderr === 'function') spec.stderr(parsed.error + '\n' + USAGE + '\n');
    return 2;
  }
  try {
    const result = computeResult(parsed, spec.engine, spec.input, spec.version);
    spec.stdout(formatResult(parsed.command, result, parsed.options) + '\n');
    return 0;
  } catch (err) {
    if (typeof spec.stderr === 'function') spec.stderr(String(err.message || err) + '\n');
    return 1;
  }
}

module.exports = Object.freeze({
  COMMANDS: COMMANDS,
  USAGE: USAGE,
  FOOTER: FOOTER,
  parseArgs: parseArgs,
  formatResult: formatResult,
  runCli: runCli
});
