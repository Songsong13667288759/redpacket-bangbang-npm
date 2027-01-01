'use strict';
/* Host entry point: wires process.argv and sibling packages to the CLI. */
const createHost = require('../index.js').createHost;
const engine = require('@redpacket-bangbang/engine');
const cli = require('@redpacket-bangbang/cli');
const host = createHost({engine: engine, cli: cli});
const code = host.run(process.argv.slice(2));
process.exitCode = code;
