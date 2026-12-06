// Web Serial API Controller for Arduino UNO Bidirectional HIL (115200 baud)
// Protocol RX (20Hz): GCS,<roll>,<pitch>,<throttle>,<armed>,<rth>,<gimbal>\n
// Protocol TX (1-byte UTF-8): 'A' | 'D' | 'R' | 'L' | 'C' | '+' | '-'

export const SERIAL_BAUD_RATE = 115200;
export const VALID_TX_COMMANDS = new Set(['A', 'D', 'R', 'L', 'C', '+', '-']);

function clampInt(value, min, max) {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Strictly parses an incoming telemetry line:
 * GCS,<roll>,<pitch>,<throttle>,<armed>,<rth>,<gimbal>
 * Returns null if line is malformed or startup noise.
 */
export function parseTelemetryLine(rawLine) {
  if (typeof rawLine !== 'string') return null;
  const line = rawLine.trim();
  if (!line || !line.startsWith('GCS,')) return null;

  const parts = line.split(',');
  if (parts.length !== 7) return null;

  const intPattern = /^-?\d+$/;
  for (let i = 1; i < 7; i += 1) {
    if (!intPattern.test(parts[i].trim())) {
      return null;
    }
  }

  const roll = clampInt(Number.parseInt(parts[1], 10), -100, 100);
  const pitch = clampInt(Number.parseInt(parts[2], 10), -100, 100);
  const throttle = clampInt(Number.parseInt(parts[3], 10), 0, 100);
  const armed = Number.parseInt(parts[4], 10) === 1 ? 1 : 0;
  const rth = Number.parseInt(parts[5], 10) === 1 ? 1 : 0;
  const gimbal = clampInt(Number.parseInt(parts[6], 10), 35, 145);

  return {
    roll,
    pitch,
    throttle: armed === 0 ? 0 : throttle,
    armed,
    rth,
    gimbal,
    raw: line,
  };
}

export function isWebSerialSupported() {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export class WebSerialController {
  constructor({ onTelemetry, onRawRx, onRawTx, onStatusChange, onError }) {
    this.onTelemetry = onTelemetry;
    this.onRawRx = onRawRx;
    this.onRawTx = onRawTx;
    this.onStatusChange = onStatusChange;
    this.onError = onError;

    this.port = null;
    this.reader = null;
    this.writer = null;
    this.isConnected = false;
    this.keepReading = false;
    this.readLoopPromise = null;
    this.writeQueue = Promise.resolve();
    this.encoder = new TextEncoder();
    this.decoder = new TextDecoder('utf-8');
    this.lineBuffer = '';

    this.handleHardwareDisconnect = this.handleHardwareDisconnect.bind(this);
  }

  handleHardwareDisconnect(event) {
    if (this.port && event?.target === this.port) {
      this.onError?.('Arduino USB bağlantısı fiziksel olarak kesildi.');
      this.disconnect({ silentPortMissing: true });
    }
  }

  async connect() {
    if (!isWebSerialSupported()) {
      const msg = 'Bu tarayıcı Web Serial API desteklemiyor. Chrome veya Edge kullanın.';
      this.onError?.(msg);
      throw new Error(msg);
    }

    if (this.isConnected) return;

    let port;
    try {
      port = await navigator.serial.requestPort();
    } catch (err) {
      // User cancelled port picker
      if (err?.name === 'NotFoundError') {
        return false;
      }
      this.onError?.(`Port seçimi başarısız: ${err?.message || err}`);
      return false;
    }

    try {
      await port.open({ baudRate: SERIAL_BAUD_RATE });
    } catch (err) {
      this.onError?.(`Seri port açılamadı (${SERIAL_BAUD_RATE} baud): ${err?.message || err}`);
      return false;
    }

    this.port = port;
    this.isConnected = true;
    this.keepReading = true;
    this.lineBuffer = '';

    if (port.writable) {
      this.writer = port.writable.getWriter();
    }

    navigator?.serial?.addEventListener?.('disconnect', this.handleHardwareDisconnect);
    this.onStatusChange?.(true, port.getInfo?.() || {});

    this.readLoopPromise = this.startReadLoop();
    return true;
  }

  async startReadLoop() {
    if (!this.port || !this.port.readable) return;

    try {
      this.reader = this.port.readable.getReader();
      while (this.keepReading) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (!value) continue;

        const chunk = this.decoder.decode(value, { stream: true });
        this.lineBuffer += chunk;

        let newlineIndex = this.lineBuffer.indexOf('\n');
        while (newlineIndex !== -1) {
          const line = this.lineBuffer.slice(0, newlineIndex).replace(/\r$/, '');
          this.lineBuffer = this.lineBuffer.slice(newlineIndex + 1);

          if (line.length > 0) {
            this.onRawRx?.(line);
            const parsed = parseTelemetryLine(line);
            if (parsed) {
              this.onTelemetry?.(parsed);
            }
          }

          newlineIndex = this.lineBuffer.indexOf('\n');
        }

        // Guard against unbounded line buffer if line endings are corrupted
        if (this.lineBuffer.length > 1024) {
          this.lineBuffer = '';
        }
      }
    } catch (err) {
      if (this.keepReading) {
        this.onError?.(`Seri okuma hatası: ${err?.message || err}`);
      }
    } finally {
      if (this.reader) {
        try {
          this.reader.releaseLock();
        } catch {
          // ignore release errors
        }
        this.reader = null;
      }
      if (this.keepReading) {
        // Stream ended unexpectedly
        await this.disconnect({ silentPortMissing: true });
      }
    }
  }

  sendCommand(cmd) {
    if (!this.isConnected || !this.writer) return Promise.resolve(false);
    if (!VALID_TX_COMMANDS.has(cmd)) return Promise.resolve(false);

    const payload = this.encoder.encode(cmd);
    this.writeQueue = this.writeQueue
      .then(async () => {
        if (!this.isConnected || !this.writer) return false;
        await this.writer.write(payload);
        this.onRawTx?.(cmd);
        return true;
      })
      .catch((err) => {
        this.onError?.(`Seri yazma hatası (${cmd}): ${err?.message || err}`);
        return false;
      });

    return this.writeQueue;
  }

  async disconnect() {
    if (!this.port && !this.isConnected) return;

    this.keepReading = false;
    this.isConnected = false;

    navigator?.serial?.removeEventListener?.('disconnect', this.handleHardwareDisconnect);

    try {
      if (this.reader) {
        await this.reader.cancel();
      }
    } catch {
      // ignore cancel errors
    }

    if (this.readLoopPromise) {
      try {
        await this.readLoopPromise;
      } catch {
        // ignore
      }
      this.readLoopPromise = null;
    }

    if (this.writer) {
      try {
        this.writer.releaseLock();
      } catch {
        // ignore
      }
      this.writer = null;
    }

    if (this.port) {
      try {
        await this.port.close();
      } catch {
        // ignore close errors
      }
      this.port = null;
    }

    this.onStatusChange?.(false, null);
  }
}
