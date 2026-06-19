/**
 * Browser-compatible net module
 *
 * Provides net.Socket (Duplex stream) and net.Server for TCP-like
 * connections. In the browser:
 * - Client sockets wrap WebSocket for external connections
 * - Server sockets use the Service Worker bridge for local routing
 */

import { EventEmitter } from './events';
import { Duplex } from './stream';

// Global server registry for SW bridge communication
const serverRegistry: Map<string, NetServer> = new Map();

// ============================================================================
// Socket Options
// ============================================================================

export interface SocketConnectOptions {
  port: number;
  host?: string;
  localAddress?: string;
  localPort?: number;
  family?: number;
  hints?: number;
  lookup?: (hostname: string, options: any, callback: (err: Error | null, address: string, family: number) => void) => void;
}

export interface SocketConstructorOptions {
  fd?: number;
  readable?: boolean;
  writable?: boolean;
  allowHalfOpen?: boolean;
  emitClose?: boolean;
  autoDestroy?: boolean;
  decodeStrings?: boolean;
  encoding?: string;
  highWaterMark?: number;
}

// ============================================================================
// net.Socket
// ============================================================================

export class Socket extends Duplex {
  remoteAddress?: string;
  remotePort?: number;
  localAddress?: string;
  localPort?: number;
  connecting: boolean = false;
  pending: boolean = false;
  readyState: string = 'closed';
  bufferSize: number = 0;
  bytesRead: number = 0;
  bytesWritten: number = 0;
  destroyed: boolean = false;

  private _ws: WebSocket | null = null;
  private _virtualPipe: boolean = false;
  private _writeBuffer: Uint8Array[] = [];
  private _timeout: number = 0;
  private _timeoutId: ReturnType<typeof setTimeout> | null = null;
  private _keepAlive: boolean = false;
  private _noDelay: boolean = false;

  constructor(options?: SocketConstructorOptions) {
    super({
      allowHalfOpen: options?.allowHalfOpen ?? false,
      emitClose: options?.emitClose ?? true,
      autoDestroy: options?.autoDestroy ?? true,
      decodeStrings: options?.decodeStrings ?? true,
      encoding: options?.encoding as any,
      highWaterMark: options?.highWaterMark,
    });
  }

  // Connect to a remote host
  connect(options: SocketConnectOptions | number, host?: string): this {
    const port = typeof options === 'number' ? options : options.port;
    const hostname = typeof options === 'object' ? (options.host ?? 'localhost') : (host ?? 'localhost');

    this.connecting = true;
    this.pending = true;
    this.readyState = 'opening';

    // Check if connecting to local virtual server
    if (this._isLocalConnection(hostname, port)) {
      this._connectVirtual(port);
    } else {
      this._connectWebSocket(hostname, port);
    }

    return this;
  }

  private _isLocalConnection(host: string, port: number): boolean {
    // Check if connecting to localhost or 127.0.0.1 on a registered server port
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0';
    return isLocal && (serverRegistry.has(`localhost:${port}`) || serverRegistry.has(`0.0.0.0:${port}`));
  }

  private _connectVirtual(port: number): void {
    this._virtualPipe = true;
    // Try both localhost and 0.0.0.0
    const serverKey = serverRegistry.has(`localhost:${port}`) ? `localhost:${port}` : `0.0.0.0:${port}`;
    const server = serverRegistry.get(serverKey);

    if (!server) {
      this._destroy(new Error(`ECONNREFUSED: Connection refused to localhost:${port}`));
      return;
    }

    // Simulate async connection
    setTimeout(() => {
      this.connecting = false;
      this.pending = false;
      this.readyState = 'open';
      this.localAddress = '127.0.0.1';
      this.localPort = Math.floor(Math.random() * 64512) + 1024;
      this.remoteAddress = '127.0.0.1';
      this.remotePort = port;

      // Notify server of new connection
      server._handleConnection(this);

      this.emit('connect');
      this.emit('ready');
    }, 0);
  }

  private _connectWebSocket(host: string, port: number): void {
    const protocol = port === 443 ? 'wss' : 'ws';
    const url = `${protocol}://${host}:${port}`;

    try {
      this._ws = new WebSocket(url);
      this._ws.binaryType = 'arraybuffer';

      this._ws.onopen = () => {
        this.connecting = false;
        this.pending = false;
        this.readyState = 'open';
        this.remoteAddress = host;
        this.remotePort = port;
        this.emit('connect');
        this.emit('ready');
      };

      this._ws.onmessage = (event) => {
        const data = event.data instanceof ArrayBuffer
          ? Buffer.from(new Uint8Array(event.data))
          : Buffer.from(String(event.data));

        this.bytesRead += data.length;

        if (!this.push(data)) {
          this._ws?.close();
        }
      };

      this._ws.onerror = (event) => {
        const err = new Error('WebSocket error');
        this.emit('error', err);
        this._destroy(err);
      };

      this._ws.onclose = (event) => {
        this.push(null);
        this._destroy(null);
      };
    } catch (err) {
      this._destroy(err as Error);
    }
  }

  // Duplex implementation
  _read(_size: number): void {
    // Data is pushed via WebSocket onmessage or virtual pipe
  }

  _write(chunk: any, encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    const buf = this._toBuffer(chunk, encoding);

    if (this._virtualPipe) {
      // For virtual pipes, buffer writes until we have a consumer
      this._writeBuffer.push(buf);
      this.bytesWritten += buf.length;
      this.emit('data-written', buf);
      callback();
      return;
    }

    if (this._ws && this._ws.readyState === WebSocket.OPEN) {
      try {
        this._ws.send(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
        this.bytesWritten += buf.length;
        callback();
      } catch (err) {
        callback(err as Error);
      }
    } else {
      callback(new Error('Socket is not connected'));
    }
  }

  _final(callback: () => void): void {
    if (this._ws) {
      this._ws.close();
    }
    callback();
  }

  _destroy(error: Error | null, callback: (error: Error | null) => void): void {
    this.destroyed = true;
    this.readyState = 'closed';
    this.connecting = false;
    this.pending = false;

    if (this._ws) {
      this._ws.close();
      this._ws = null;
    }

    if (this._timeoutId) {
      clearTimeout(this._timeoutId);
      this._timeoutId = null;
    }

    if (error) {
      this.emit('error', error);
    }
    this.emit('close', error ? true : false);

    callback(error);
  }

  private _toBuffer(chunk: any, encoding: BufferEncoding): Uint8Array {
    if (chunk instanceof Uint8Array) {
      return chunk;
    }
    if (typeof chunk === 'string') {
      return new TextEncoder().encode(chunk);
    }
    if (chunk instanceof ArrayBuffer) {
      return new Uint8Array(chunk);
    }
    return new Uint8Array(chunk);
  }

  // Public API
  setEncoding(encoding?: string): this {
    if (encoding) {
      this.setEncoding(encoding as BufferEncoding);
    }
    return this;
  }

  setKeepAlive(enable?: boolean, initialDelay?: number): this {
    this._keepAlive = enable ?? true;
    // In browser, this is a no-op but we track the state
    return this;
  }

  setNoDelay(noDelay?: boolean): this {
    this._noDelay = noDelay ?? true;
    // In browser, this is a no-op but we track the state
    return this;
  }

  setTimeout(timeout: number, callback?: () => void): this {
    this._timeout = timeout;

    if (this._timeoutId) {
      clearTimeout(this._timeoutId);
    }

    if (timeout > 0) {
      this._timeoutId = setTimeout(() => {
        this.emit('timeout');
        if (callback) callback();
      }, timeout);
    }

    return this;
  }

  ref(): this {
    // No-op in browser
    return this;
  }

  unref(): this {
    // No-op in browser
    return this;
  }

  // For virtual pipe connections - get buffered data
  _getWriteBuffer(): Uint8Array[] {
    return this._writeBuffer.splice(0);
  }
}

// ============================================================================
// net.Server
// ============================================================================

export interface ServerOptions {
  allowHalfOpen?: boolean;
  pauseOnConnect?: boolean;
  noDelay?: boolean;
  keepAlive?: boolean;
  keepAliveInitialDelay?: number;
}

export type ConnectionListener = (socket: Socket) => void;

export class Server extends EventEmitter {
  listening: boolean = false;
  maxConnections: number = 0;
  connections: number = 0;
  address: { port: number; family: string; address: string } | null = null;

  private _port: number = 0;
  private _host: string = '0.0.0.0';
  private _backlog: number = 511;
  private _allowHalfOpen: boolean;
  private _pauseOnConnect: boolean;
  private _sockets: Set<Socket> = new Set();
  private _serverKey: string = '';

  constructor(options?: ServerOptions | ConnectionListener, connectionListener?: ConnectionListener) {
    super();

    if (typeof options === 'function') {
      connectionListener = options;
      options = {};
    }

    this._allowHalfOpen = options?.allowHalfOpen ?? false;
    this._pauseOnConnect = options?.pauseOnConnect ?? false;

    if (connectionListener) {
      this.on('connection', connectionListener);
    }
  }

  listen(port?: number, hostname?: string, backlog?: number, listeningListener?: () => void): this;
  listen(port?: number, hostname?: string, listeningListener?: () => void): this;
  listen(port?: number, backlog?: number, listeningListener?: () => void): this;
  listen(port?: number, listeningListener?: () => void): this;
  listen(options: { port?: number; host?: string; backlog?: number }, listeningListener?: () => void): this;
  listen(path: string, backlog?: number, listeningListener?: () => void): this;
  listen(path: string, listeningListener?: () => void): this;
  listen(...args: any[]): this {
    let port: number = 0;
    let host: string = '0.0.0.0';
    let backlog: number = 511;
    let callback: (() => void) | undefined;

    // Parse arguments
    if (typeof args[0] === 'object' && args[0] !== null) {
      const opts = args[0];
      port = opts.port ?? 0;
      host = opts.host ?? '0.0.0.0';
      backlog = opts.backlog ?? 511;
      callback = typeof args[1] === 'function' ? args[1] : undefined;
    } else if (typeof args[0] === 'string') {
      // Path-based listen (Unix socket) - not supported in browser
      throw new Error('Unix socket paths are not supported in the browser');
    } else {
      port = typeof args[0] === 'number' ? args[0] : 0;
      if (typeof args[1] === 'number') {
        backlog = args[1];
        callback = typeof args[2] === 'function' ? args[2] : undefined;
      } else if (typeof args[1] === 'string') {
        host = args[1];
        callback = typeof args[2] === 'function' ? args[2] : undefined;
      } else {
        callback = typeof args[1] === 'function' ? args[1] : undefined;
      }
    }

    this._port = port;
    this._host = host;
    this._backlog = backlog;

    // Register in global registry
    this._serverKey = `${host}:${port}`;
    serverRegistry.set(this._serverKey, this);

    this.listening = true;
    this.address = { port, family: 'IPv4', address: host };

    // Emit listening asynchronously
    setTimeout(() => {
      this.emit('listening');
      if (callback) callback();
    }, 0);

    return this;
  }

  close(callback?: (err?: Error) => void): this {
    if (!this.listening) {
      const err = new Error('Server is not running');
      if (callback) {
        callback(err);
      } else {
        this.emit('error', err);
      }
      return this;
    }

    // Unregister from registry
    serverRegistry.delete(this._serverKey);

    // Close all sockets
    for (const socket of this._sockets) {
      socket.destroy();
    }
    this._sockets.clear();

    this.listening = false;
    this.address = null;

    setTimeout(() => {
      this.emit('close');
      if (callback) callback();
    }, 0);

    return this;
  }

  getConnections(callback: (err: Error | null, count: number) => void): this {
    callback(null, this.connections);
    return this;
  }

  ref(): this {
    return this;
  }

  unref(): this {
    return this;
  }

  // Internal: handle new connection from virtual pipe
  _handleConnection(socket: Socket): void {
    this._sockets.add(socket);
    this.connections++;

    socket.on('close', () => {
      this._sockets.delete(socket);
      this.connections--;
    });

    if (this._pauseOnConnect) {
      socket.pause();
    }

    this.emit('connection', socket);
  }

  // Internal: handle HTTP request from Service Worker
  _handleHTTPRequest(req: any, res: any): void {
    this.emit('request', req, res);
  }
}

// ============================================================================
// Module API
// ============================================================================

export function createConnection(options: SocketConnectOptions | number, host?: string): Socket {
  const socket = new Socket();
  return socket.connect(options, host);
}

export function createServer(options?: ServerOptions | ConnectionListener, connectionListener?: ConnectionListener): Server {
  return new Server(options, connectionListener);
}

export function isIP(input: string): number {
  if (isIPv4(input)) return 4;
  if (isIPv6(input)) return 6;
  return 0;
}

export function isIPv4(input: string): boolean {
  const parts = input.split('.');
  if (parts.length !== 4) return false;
  return parts.every(part => {
    const num = parseInt(part, 10);
    return !isNaN(num) && num >= 0 && num <= 255 && String(num) === part;
  });
}

export function isIPv6(input: string): boolean {
  if (!input.includes(':')) return false;
  const parts = input.split(':');
  if (parts.length > 8) return false;
  return parts.every(part => {
    if (part === '') return true; // :: shorthand
    return /^[0-9a-fA-F]{1,4}$/.test(part);
  });
}

// Export the server registry for SW bridge access
export function getServerRegistry(): Map<string, NetServer> {
  return serverRegistry;
}

// Type alias for internal use
type NetServer = Server;

export function createNetModule(): any {
  return {
    Socket,
    Server,
    createConnection,
    connect: createConnection,
    createServer,
    isIP,
    isIPv4,
    isIPv6,
  };
}
