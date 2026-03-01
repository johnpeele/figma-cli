#!/usr/bin/env node
/**
 * figma-cli — Control Figma from your terminal via WebSocket
 *
 * Usage:
 *   figma-cli start                            Start the bridge server
 *   figma-cli status                           Check bridge + plugin connection
 *   figma-cli exec "<js code>"                 Run JS in Figma's plugin context
 *   figma-cli add-variables <names...>         Add variables to a collection
 *   figma-cli create-frame [options]           Create a frame
 *   figma-cli create-text "<content>"          Create a text node
 *   figma-cli create-component [options]       Create a component
 *   figma-cli set-fill <hex>                   Set fill on selected nodes
 *   figma-cli rename-nodes "<template>"        Rename selected nodes ({i}, {name})
 *   figma-cli get-selection                    Print current selection
 *   figma-cli select-all                       Select all nodes on page
 *   figma-cli list-pages                       List all pages
 *   figma-cli switch-page <name>               Switch to a page
 *   figma-cli list-variables                   List all variables
 *   figma-cli document-info                    Print document info
 *   figma-cli repl                             Interactive REPL mode
 */

const { program } = require('commander');
const FigmaClient = require('./client');
const FigmaBridge = require('../server/bridge');
const readline = require('readline');
const { spawn } = require('child_process');
const path = require('path');

// ── Helpers ──────────────────────────────────────────────────────────────────

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3
    ? h.split('').map(c => c + c).join('')
    : h;
  const n = parseInt(full, 16);
  return {
    r: ((n >> 16) & 0xff) / 255,
    g: ((n >> 8) & 0xff) / 255,
    b: (n & 0xff) / 255,
  };
}

function printResult(result) {
  console.log(JSON.stringify(result, null, 2));
}

function printError(err) {
  console.error(`\x1b[31m✗ ${err.message}\x1b[0m`);
  process.exit(1);
}

async function run(command, args = {}, timeoutMs) {
  const client = new FigmaClient();
  try {
    const result = await client.send(command, args, timeoutMs);
    printResult(result);
    client.close();
  } catch (err) {
    client.close();
    printError(err);
  }
}

// ── Commands ──────────────────────────────────────────────────────────────────

program
  .name('figma-cli')
  .description('Control Figma from your terminal via WebSocket bridge')
  .version('1.0.0');

// START — launch the bridge server in-process
program
  .command('start')
  .description('Start the WebSocket bridge server')
  .option('-p, --port <port>', 'Port to listen on', '9001')
  .action((opts) => {
    process.env.FIGMA_BRIDGE_PORT = opts.port;
    const bridge = new FigmaBridge();
    bridge.start();
    console.log(`\x1b[36m
  ╔═══════════════════════════════════════╗
  ║        Figma CLI Bridge v1.0          ║
  ╠═══════════════════════════════════════╣
  ║  Port   : ${opts.port.padEnd(27)}║
  ║  Status : Waiting for Figma plugin…  ║
  ╚═══════════════════════════════════════╝
\x1b[0m`);
    console.log('\x1b[90m1. Open Figma Desktop\x1b[0m');
    console.log('\x1b[90m2. Plugins → Development → Import plugin from manifest\x1b[0m');
    console.log('\x1b[90m3. Select figma-cli/plugin/manifest.json\x1b[0m');
    console.log('\x1b[90m4. Run the "Figma CLI Bridge" plugin\x1b[0m\n');

    bridge.on('plugin:connected', () => {
      console.log('\x1b[32m✓ Figma is ready! Start typing commands.\x1b[0m\n');
    });

    process.on('SIGINT', () => {
      console.log('\n\x1b[33mBridge stopped.\x1b[0m');
      process.exit(0);
    });
  });

// STATUS
program
  .command('status')
  .description('Check bridge and plugin connection')
  .action(async () => {
    const WebSocket = require('ws');
    const port = process.env.FIGMA_BRIDGE_PORT || 9001;
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    ws.on('open', () => {
      console.log(`\x1b[32m✓ Bridge running on port ${port}\x1b[0m`);
      // Try a lightweight command
      const client = new FigmaClient();
      client.send('document-info', {}, 3000)
        .then(r => {
          console.log(`\x1b[32m✓ Figma plugin connected — "${r.name}" (${r.pages} pages)\x1b[0m`);
          client.close();
        })
        .catch(() => {
          console.log('\x1b[33m⚠ Bridge running but Figma plugin not connected\x1b[0m');
          console.log('  → Open Figma and run the "Figma CLI Bridge" plugin');
          client.close();
        });
    });
    ws.on('error', () => {
      console.log(`\x1b[31m✗ Bridge not running on port ${port}\x1b[0m`);
      console.log('  → Run: figma-cli start');
      process.exit(1);
    });
  });

// EXEC — run arbitrary JS
program
  .command('exec <code>')
  .description('Execute JavaScript directly in Figma\'s Plugin API context')
  .option('-t, --timeout <ms>', 'Timeout in milliseconds', '30000')
  .action(async (code, opts) => {
    await run('eval', { code }, parseInt(opts.timeout));
  });

// ADD-VARIABLES
program
  .command('add-variables <names...>')
  .description('Add variables to a Figma variable collection')
  .option('-c, --collection <name>', 'Collection name', 'CLI Variables')
  .option('--type <type>', 'Variable type (STRING|FLOAT|BOOLEAN|COLOR)', 'STRING')
  .option('--value <value>', 'Default value for all variables')
  .option('--prefix <prefix>', 'Name prefix')
  .option('--from-json <json>', 'JSON array of {name, value, type} objects')
  .action(async (names, opts) => {
    let variables;

    if (opts.fromJson) {
      variables = JSON.parse(opts.fromJson);
    } else {
      variables = names.map(name => ({
        name: opts.prefix ? `${opts.prefix}/${name}` : name,
        type: opts.type,
        value: opts.value,
      }));
    }

    await run('add-variables', { collection: opts.collection, variables });
  });

// LIST-VARIABLES
program
  .command('list-variables')
  .description('List all variables in the document')
  .action(async () => run('list-variables'));

// CREATE-FRAME
program
  .command('create-frame')
  .description('Create a frame on the current page')
  .option('-n, --name <name>', 'Frame name', 'Frame')
  .option('-x, --x <x>', 'X position', '0')
  .option('-y, --y <y>', 'Y position', '0')
  .option('-w, --width <w>', 'Width', '400')
  .option('-h, --height <h>', 'Height', '300')
  .option('--color <hex>', 'Background color (hex)', '#FFFFFF')
  .action(async (opts) => {
    await run('create-frame', {
      name: opts.name,
      x: parseInt(opts.x),
      y: parseInt(opts.y),
      width: parseInt(opts.width),
      height: parseInt(opts.height),
      color: { ...hexToRgb(opts.color), a: 1 },
    });
  });

// CREATE-TEXT
program
  .command('create-text <content>')
  .description('Create a text node')
  .option('-x, --x <x>', 'X position', '0')
  .option('-y, --y <y>', 'Y position', '0')
  .option('-s, --size <size>', 'Font size', '16')
  .option('--color <hex>', 'Text color (hex)', '#000000')
  .option('--font <family>', 'Font family', 'Inter')
  .action(async (content, opts) => {
    await run('create-text', {
      content,
      x: parseInt(opts.x),
      y: parseInt(opts.y),
      size: parseInt(opts.size),
      color: hexToRgb(opts.color),
      fontFamily: opts.font,
    });
  });

// CREATE-COMPONENT
program
  .command('create-component')
  .description('Create a component')
  .option('-n, --name <name>', 'Component name', 'Component')
  .option('-w, --width <w>', 'Width', '200')
  .option('-h, --height <h>', 'Height', '100')
  .action(async (opts) => {
    await run('create-component', {
      name: opts.name,
      width: parseInt(opts.width),
      height: parseInt(opts.height),
    });
  });

// SET-FILL
program
  .command('set-fill <hex>')
  .description('Set fill color on selected nodes (or specify --nodes)')
  .option('--nodes <ids>', 'Comma-separated node IDs (default: selection)')
  .action(async (hex, opts) => {
    const args = { color: { ...hexToRgb(hex), a: 1 } };
    if (opts.nodes) args.nodeIds = opts.nodes.split(',');
    await run('set-fill', args);
  });

// RENAME-NODES
program
  .command('rename-nodes <template>')
  .description('Rename selected nodes. Template vars: {i} {i0} {name} {type}')
  .action(async (template) => run('rename-nodes', { template }));

// GET-SELECTION
program
  .command('get-selection')
  .description('Get the current selection')
  .action(async () => run('get-selection'));

// SELECT-ALL
program
  .command('select-all')
  .description('Select all nodes on current page')
  .action(async () => run('select-all'));

// DESELECT
program
  .command('deselect')
  .description('Clear selection')
  .action(async () => run('deselect'));

// LIST-PAGES
program
  .command('list-pages')
  .description('List all pages in the document')
  .action(async () => run('list-pages'));

// SWITCH-PAGE
program
  .command('switch-page <name>')
  .description('Switch to a page by name')
  .action(async (name) => run('switch-page', { name }));

// DOCUMENT-INFO
program
  .command('document-info')
  .description('Print document information')
  .action(async () => run('document-info'));

// EXPORT
program
  .command('export')
  .description('Export selected nodes')
  .option('--format <fmt>', 'Format: PNG, SVG, PDF', 'PNG')
  .option('--scale <scale>', 'Scale multiplier', '1')
  .option('--nodes <ids>', 'Comma-separated node IDs (default: selection)')
  .action(async (opts) => {
    const args = { format: opts.format, scale: parseFloat(opts.scale) };
    if (opts.nodes) args.nodeIds = opts.nodes.split(',');
    const result = await (async () => {
      const client = new FigmaClient();
      try { return await client.send('export', args); }
      finally { client.close(); }
    })();
    // Write exported files
    const fs = require('fs');
    for (const exp of result.exports) {
      const filename = `${exp.name}.${opts.format.toLowerCase()}`;
      fs.writeFileSync(filename, Buffer.from(exp.bytes));
      console.log(`\x1b[32m✓ Saved ${filename}\x1b[0m`);
    }
  });

// REPL — interactive mode
program
  .command('repl')
  .description('Interactive REPL — type commands directly')
  .action(async () => {
    const client = new FigmaClient();

    console.log('\x1b[36m╔══════════════════════════════════╗');
    console.log('║     Figma CLI — REPL Mode        ║');
    console.log('╚══════════════════════════════════╝\x1b[0m');
    console.log('Type JS to exec in Figma, or built-in commands.');
    console.log('Examples:');
    console.log('  \x1b[90mfigma.currentPage.name\x1b[0m');
    console.log('  \x1b[90mcreate-frame --name "Hero" --width 1440 --height 900\x1b[0m');
    console.log('  \x1b[90madd-variables primary secondary --collection Colors --type COLOR\x1b[0m');
    console.log('Type \x1b[33mexit\x1b[0m to quit.\n');

    try {
      await client.connect();
      console.log('\x1b[32m✓ Connected\x1b[0m\n');
    } catch (err) {
      printError(err);
    }

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.setPrompt('\x1b[36mfigma>\x1b[0m ');
    rl.prompt();

    rl.on('line', async (line) => {
      const input = line.trim();
      if (!input) { rl.prompt(); return; }
      if (input === 'exit' || input === 'quit') { rl.close(); return; }

      try {
        // If it looks like a raw JS expression, exec it
        if (input.startsWith('figma.') || input.startsWith('const ') || input.startsWith('let ') || input.startsWith('(')) {
          const result = await client.send('eval', { code: `return ${input}` });
          console.log('\x1b[32m→\x1b[0m', JSON.stringify(result, null, 2));
        } else {
          // Parse as CLI-style command
          const argv = ['node', 'figma-cli', ...shellSplit(input)];
          // Use program to parse sub-command and forward to send()
          console.log('\x1b[90mTip: for built-in commands run in a new terminal: figma-cli ' + input + '\x1b[0m');
          // Direct eval fallback
          const result = await client.send('eval', { code: `return (function(figma, args){ ${input} })(figma, {})` });
          console.log('\x1b[32m→\x1b[0m', JSON.stringify(result, null, 2));
        }
      } catch (err) {
        console.log('\x1b[31m✗\x1b[0m', err.message);
      }

      rl.prompt();
    });

    rl.on('close', () => {
      client.close();
      console.log('\nBye!');
      process.exit(0);
    });
  });

function shellSplit(str) {
  const parts = [];
  let current = '';
  let inQuote = false;
  let quoteChar = '';
  for (const ch of str) {
    if (inQuote) {
      if (ch === quoteChar) inQuote = false;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      inQuote = true; quoteChar = ch;
    } else if (ch === ' ') {
      if (current) { parts.push(current); current = ''; }
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts;
}

program.parseAsync(process.argv).catch(printError);
