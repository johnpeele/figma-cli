#!/usr/bin/env node
/**
 * Figma CLI Bridge Server
 * Runs locally on your Mac. Figma plugin connects to this.
 * CLI sends commands through here into Figma's Plugin API context.
 */

const WebSocket = require('ws');
const { EventEmitter } = require('events');

const PORT = process.env.FIGMA_BRIDGE_PORT || 9001;

class FigmaBridge extends EventEmitter {
  constructor() {
    super();
    this.figmaSocket = null;   // connection FROM the Figma plugin
    this.cliSockets = new Set(); // connections FROM cli sessions
    this.pendingCommands = new Map(); // id -> { resolve, reject, timeout }
    this.cmdCounter = 0;
  }

  start() {
    this.wss = new WebSocket.Server({ port: PORT, host: '127.0.0.1' });

    this.wss.on('listening', () => {
      if (process.env.FIGMA_BRIDGE_LOG !== '0') {
        console.log(`[bridge] listening on ws://127.0.0.1:${PORT}`);
      }
    });

    this.wss.on('connection', (ws, req) => {
      const type = new URL(req.url, `http://127.0.0.1`).searchParams.get('type');

      if (type === 'plugin') {
        this._handlePluginConnection(ws);
      } else {
        this._handleCliConnection(ws);
      }
    });

    this.wss.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`[bridge] Port ${PORT} already in use — bridge may already be running.`);
        process.exit(1);
      }
      console.error('[bridge] error:', err.message);
    });
  }

  _handlePluginConnection(ws) {
    console.log('[bridge] Figma plugin connected');
    this.figmaSocket = ws;
    this.emit('plugin:connected');

    // Send a ping every 25s to keep the connection alive and detect drops.
    // Browser WebSockets respond to protocol-level pings automatically.
    const heartbeat = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.ping();
    }, 25000);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw);
        if (msg.id && this.pendingCommands.has(msg.id)) {
          const { resolve, reject, timeout } = this.pendingCommands.get(msg.id);
          clearTimeout(timeout);
          this.pendingCommands.delete(msg.id);
          if (msg.error) reject(new Error(msg.error));
          else resolve(msg.result);
        }
        // broadcast events (e.g. selection change) to all CLI sockets
        if (msg.event) {
          this._broadcastToCli(msg);
        }
      } catch (e) {
        console.error('[bridge] bad message from plugin:', e.message);
      }
    });

    ws.on('close', () => {
      clearInterval(heartbeat);
      console.log('[bridge] Figma plugin disconnected');
      this.figmaSocket = null;
      this.emit('plugin:disconnected');
      // reject all pending
      for (const [id, { reject, timeout }] of this.pendingCommands) {
        clearTimeout(timeout);
        reject(new Error('Figma plugin disconnected'));
      }
      this.pendingCommands.clear();
    });
  }

  _handleCliConnection(ws) {
    this.cliSockets.add(ws);
    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw);
        if (msg.type === 'command') {
          try {
            const result = await this.sendToFigma(msg.payload);
            ws.send(JSON.stringify({ id: msg.id, result }));
          } catch (err) {
            ws.send(JSON.stringify({ id: msg.id, error: err.message }));
          }
        }
      } catch (e) {
        ws.send(JSON.stringify({ error: 'Bad request' }));
      }
    });
    ws.on('close', () => this.cliSockets.delete(ws));
  }

  _broadcastToCli(msg) {
    const raw = JSON.stringify(msg);
    for (const ws of this.cliSockets) {
      if (ws.readyState === WebSocket.OPEN) ws.send(raw);
    }
  }

  sendToFigma(payload, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      if (!this.figmaSocket || this.figmaSocket.readyState !== WebSocket.OPEN) {
        return reject(new Error('Figma plugin not connected. Open Figma and run the plugin.'));
      }
      const id = `cmd_${++this.cmdCounter}_${Date.now()}`;
      const timeout = setTimeout(() => {
        this.pendingCommands.delete(id);
        reject(new Error(`Command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.pendingCommands.set(id, { resolve, reject, timeout });
      this.figmaSocket.send(JSON.stringify({ id, ...payload }));
    });
  }

  get isPluginConnected() {
    return this.figmaSocket && this.figmaSocket.readyState === WebSocket.OPEN;
  }
}

// Run standalone if called directly
if (require.main === module) {
  const bridge = new FigmaBridge();
  bridge.start();
  bridge.on('plugin:connected', () => process.stdout.write('\x1b[32m✓ Figma plugin connected\x1b[0m\n'));
  bridge.on('plugin:disconnected', () => process.stdout.write('\x1b[33m⚠ Figma plugin disconnected\x1b[0m\n'));
}

module.exports = FigmaBridge;
