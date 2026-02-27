/**
 * WebSocket client — connects to the bridge and sends commands.
 * Used by both the REPL and one-shot CLI calls.
 */

const WebSocket = require('ws');

const PORT = process.env.FIGMA_BRIDGE_PORT || 9001;

class FigmaClient {
  constructor() {
    this.ws = null;
    this.pending = new Map();
    this.counter = 0;
    this._ready = null;
  }

  connect() {
    if (this._ready) return this._ready;

    this._ready = new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);

      ws.once('open', () => {
        this.ws = ws;
        resolve();
      });

      ws.once('error', (err) => {
        if (err.code === 'ECONNREFUSED') {
          reject(new Error(
            `Cannot connect to bridge on port ${PORT}.\n` +
            `Run \`figma-cli start\` in another terminal first.`
          ));
        } else {
          reject(err);
        }
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw);
          if (msg.id && this.pending.has(msg.id)) {
            const { resolve, reject, timeout } = this.pending.get(msg.id);
            clearTimeout(timeout);
            this.pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error));
            else resolve(msg.result);
          }
        } catch (e) { /* ignore */ }
      });

      ws.on('close', () => {
        this.ws = null;
        this._ready = null;
      });
    });

    return this._ready;
  }

  async send(command, args = {}, timeoutMs = 30000) {
    await this.connect();
    const id = `cli_${++this.counter}_${Date.now()}`;

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timed out waiting for Figma response (${timeoutMs}ms)`));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timeout });
      this.ws.send(JSON.stringify({ type: 'command', id, payload: { command, args } }));
    });
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

module.exports = FigmaClient;
