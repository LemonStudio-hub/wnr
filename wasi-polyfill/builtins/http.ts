/**
 * Browser-compatible http module
 *
 * Provides HTTP client (request/get) and server (createServer) functionality.
 * - Client: Wraps the browser's fetch() API
 * - Server: Routes through Service Worker interception
 */

import { EventEmitter } from './events';
import { Readable, Writable } from './stream';
import { Socket, Server as NetServer, type ServerOptions } from './net';

// ============================================================================
// HTTP Status Codes
// ============================================================================

const STATUS_CODES: Record<number, string> = {
  100: 'Continue',
  101: 'Switching Protocols',
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  203: 'Non-Authoritative Information',
  204: 'No Content',
  205: 'Reset Content',
  206: 'Partial Content',
  300: 'Multiple Choices',
  301: 'Moved Permanently',
  302: 'Found',
  303: 'See Other',
  304: 'Not Modified',
  307: 'Temporary Redirect',
  308: 'Permanent Redirect',
  400: 'Bad Request',
  401: 'Unauthorized',
  402: 'Payment Required',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  407: 'Proxy Authentication Required',
  408: 'Request Timeout',
  409: 'Conflict',
  410: 'Gone',
  411: 'Length Required',
  412: 'Precondition Failed',
  413: 'Payload Too Large',
  414: 'URI Too Long',
  415: 'Unsupported Media Type',
  416: 'Range Not Satisfiable',
  417: 'Expectation Failed',
  418: "I'm a Teapot",
  421: 'Misdirected Request',
  422: 'Unprocessable Entity',
  423: 'Locked',
  424: 'Failed Dependency',
  425: 'Too Early',
  426: 'Upgrade Required',
  428: 'Precondition Required',
  429: 'Too Many Requests',
  431: 'Request Header Fields Too Large',
  451: 'Unavailable For Legal Reasons',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
  505: 'HTTP Version Not Supported',
  506: 'Variant Also Negotiates',
  507: 'Insufficient Storage',
  508: 'Loop Detected',
  510: 'Not Extended',
  511: 'Network Authentication Required',
};

// ============================================================================
// IncomingMessage
// ============================================================================

export class IncomingMessage extends Readable {
  method?: string;
  url?: string;
  headers: Record<string, string> = {};
  rawHeaders: string[] = [];
  statusCode?: number;
  statusMessage?: string;
  httpVersion: string = '1.1';
  httpVersionMajor: number = 1;
  httpVersionMinor: number = 1;
  socket: Socket | null = null;
  complete: boolean = false;
  aborted: boolean = false;

  private _trailers: Record<string, string> = {};
  private _rawTrailers: string[] = [];

  constructor(options?: any) {
    super(options);
  }

  _read(_size: number): void {
    // Data is pushed from the fetch response or SW bridge
  }

  get headersDistinct(): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    for (const [key, value] of Object.headers) {
      const lower = key.toLowerCase();
      if (!result[lower]) result[lower] = [];
      result[lower].push(value);
    }
    return result;
  }

  get rawHeadersDistinct(): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    for (let i = 0; i < this.rawHeaders.length; i += 2) {
      const key = this.rawHeaders[i]?.toLowerCase();
      const value = this.rawHeaders[i + 1];
      if (key) {
        if (!result[key]) result[key] = [];
        if (value) result[key].push(value);
      }
    }
    return result;
  }

  setTimeout(msecs: number, callback?: () => void): this {
    if (callback) {
      this.on('timeout', callback);
    }
    return this;
  }

  destroy(error?: Error): this {
    this.aborted = true;
    return super.destroy(error) as this;
  }

  _addHeaderLines(headers: string[] | Record<string, string>, _: number): void {
    if (Array.isArray(headers)) {
      this.rawHeaders.push(...headers);
      for (let i = 0; i < headers.length; i += 2) {
        const key = headers[i]?.toLowerCase();
        const value = headers[i + 1];
        if (key && value !== undefined) {
          this.headers[key] = value;
        }
      }
    } else {
      for (const [key, value] of Object.entries(headers)) {
        this.headers[key.toLowerCase()] = value;
        this.rawHeaders.push(key, value);
      }
    }
  }

  _addTrailerLines(headers: Record<string, string>): void {
    for (const [key, value] of Object.entries(headers)) {
      this._trailers[key.toLowerCase()] = value;
      this._rawTrailers.push(key, value);
    }
  }
}

// ============================================================================
// OutgoingMessage (base for ServerResponse and ClientRequest)
// ============================================================================

export class OutgoingMessage extends Writable {
  _headers: Record<string, string> = {};
  _headerNames: Record<string, string> = {};
  _headersSent: boolean = false;
  _contentLength: number | null = null;
  _hasBody: boolean = true;
  _trailer: string = '';
  finished: boolean = false;
  sendDate: boolean = true;

  setHeader(name: string, value: string | number | string[]): this {
    const key = name.toLowerCase();
    this._headerNames[key] = name;
    this._headers[key] = Array.isArray(value) ? value.join('; ') : String(value);
    return this;
  }

  getHeader(name: string): string | number | string[] | undefined {
    return this._headers[name.toLowerCase()];
  }

  removeHeader(name: string): void {
    const key = name.toLowerCase();
    delete this._headers[key];
    delete this._headerNames[key];
  }

  getHeaderNames(): string[] {
    return Object.keys(this._headerNames).map(k => this._headerNames[k]);
  }

  getRawHeaderNames(): string[] {
    return Object.values(this._headerNames);
  }

  get headers(): Record<string, string> {
    return { ...this._headers };
  }

  hasHeader(name: string): boolean {
    return name.toLowerCase() in this._headers;
  }

  flushHeaders(): void {
    this._headersSent = true;
  }

  get headersSent(): boolean {
    return this._headersSent;
  }

  _write(chunk: any, encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    callback();
  }
}

// ============================================================================
// ServerResponse
// ============================================================================

export class ServerResponse extends OutgoingMessage {
  statusCode: number = 200;
  statusMessage: string = '';

  private _req: IncomingMessage;
  private _chunks: Uint8Array[] = [];
  private _resolveResponse?: (data: { status: number; headers: Record<string, string>; body: string }) => void;

  constructor(req: IncomingMessage, resolveResponse?: (data: any) => void) {
    super();
    this._req = req;
    this._resolveResponse = resolveResponse;

    // Default headers
    this.setHeader('Connection', 'close');
    this.setHeader('Date', new Date().toUTCString());
  }

  assignSocket(socket: Socket): void {
    // In browser, we don't need socket assignment
  }

  detachSocket(_socket: Socket): void {
    // In browser, we don't need socket detachment
  }

  writeHead(statusCode: number, statusMessage?: string | Record<string, string>, headers?: Record<string, string>): this {
    this.statusCode = statusCode;

    if (typeof statusMessage === 'string') {
      this.statusMessage = statusMessage;
    } else if (typeof statusMessage === 'object') {
      headers = statusMessage;
    }

    if (headers) {
      for (const [key, value] of Object.entries(headers)) {
        this.setHeader(key, value);
      }
    }

    return this;
  }

  _write(chunk: any, encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    this._headersSent = true;
    const buf = this._toBuffer(chunk);
    this._chunks.push(buf);
    callback();
  }

  _final(callback: () => void): void {
    this.finished = true;
    this._headersSent = true;

    // Combine all chunks into response body
    const body = this._chunks.map(c => new TextDecoder().decode(c)).join('');

    // Send response back through SW bridge
    if (this._resolveResponse) {
      this._resolveResponse({
        status: this.statusCode,
        headers: this._headers,
        body,
      });
    }

    this.emit('finish');
    callback();
  }

  private _toBuffer(chunk: any): Uint8Array {
    if (chunk instanceof Uint8Array) return chunk;
    if (typeof chunk === 'string') return new TextEncoder().encode(chunk);
    if (chunk instanceof ArrayBuffer) return new Uint8Array(chunk);
    return new Uint8Array(chunk);
  }

  setTimeout(msecs: number, callback?: () => void): this {
    if (callback) {
      this.on('timeout', callback);
    }
    return this;
  }

  destroy(error?: Error): this {
    return super.destroy(error) as this;
  }
}

// ============================================================================
// ClientRequest
// ============================================================================

export interface RequestOptions {
  protocol?: string;
  hostname?: string;
  host?: string;
  port?: number;
  method?: string;
  path?: string;
  headers?: Record<string, string>;
  agent?: Agent | boolean;
  timeout?: number;
  signal?: AbortSignal;
  auth?: string;
}

export class ClientRequest extends OutgoingMessage {
  method: string;
  path: string;
  host: string;
  hostname: string;
  port: number;
  protocol: string;
  auth?: string;

  private _options: RequestOptions;
  private _chunks: Uint8Array[] = [];
  private _aborted: boolean = false;
  private _agent?: Agent;
  private _timeout?: number;
  private _timeoutId?: ReturnType<typeof setTimeout>;
  private _signal?: AbortSignal;
  private _callback?: (res: IncomingMessage) => void;

  constructor(options: RequestOptions, callback?: (res: IncomingMessage) => void) {
    super();

    this._options = options;
    this.method = (options.method || 'GET').toUpperCase();
    this.path = options.path || '/';
    this.host = options.host || options.hostname || 'localhost';
    this.hostname = options.hostname || options.host || 'localhost';
    this.port = options.port || (options.protocol === 'https:' ? 443 : 80);
    this.protocol = options.protocol || 'http:';
    this.auth = options.auth;
    this._agent = typeof options.agent === 'object' ? options.agent : undefined;
    this._timeout = options.timeout;
    this._signal = options.signal;
    this._callback = callback;

    if (options.headers) {
      for (const [key, value] of Object.entries(options.headers)) {
        this.setHeader(key, value);
      }
    }

    if (this._callback) {
      this.on('response', this._callback);
    }

    if (this._signal) {
      this._signal.addEventListener('abort', () => {
        this.abort();
      });
    }
  }

  _write(chunk: any, encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    const buf = chunk instanceof Uint8Array ? chunk : new TextEncoder().encode(String(chunk));
    this._chunks.push(buf);
    callback();
  }

  _final(callback: () => void): void {
    this._send().then(() => callback()).catch(err => {
      this.emit('error', err);
      callback();
    });
  }

  private async _send(): Promise<void> {
    const url = `${this.protocol}//${this.host}${this.port !== 80 && this.port !== 443 ? ':' + this.port : ''}${this.path}`;

    const headers: Record<string, string> = {};
    for (const key of Object.keys(this._headers)) {
      headers[this._headerNames[key] || key] = this._headers[key];
    }

    if (this.auth) {
      headers['Authorization'] = 'Basic ' + btoa(this.auth);
    }

    const body = this._chunks.length > 0
      ? this._chunks.map(c => new TextDecoder().decode(c)).join('')
      : undefined;

    try {
      if (this._timeout) {
        this._timeoutId = setTimeout(() => {
          this.emit('timeout');
          this.abort();
        }, this._timeout);
      }

      const response = await fetch(url, {
        method: this.method,
        headers,
        body: body && !['GET', 'HEAD'].includes(this.method) ? body : undefined,
        signal: this._signal,
      });

      if (this._timeoutId) {
        clearTimeout(this._timeoutId);
      }

      const res = new IncomingMessage();
      res.statusCode = response.status;
      res.statusMessage = response.statusText;
      res.headers = Object.fromEntries(response.headers.entries());
      res.httpVersion = '1.1';

      // Stream the response body
      if (response.body) {
        const reader = response.body.getReader();
        const pump = async () => {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              res.push(null);
              break;
            }
            res.push(Buffer.from(value));
          }
        };
        pump().catch(err => res.destroy(err));
      } else {
        const text = await response.text();
        res.push(Buffer.from(text));
        res.push(null);
      }

      this.emit('response', res);
    } catch (err: any) {
      if (this._timeoutId) {
        clearTimeout(this._timeoutId);
      }
      if (err.name === 'AbortError') {
        this.emit('abort');
      } else {
        this.emit('error', err);
      }
    }
  }

  abort(): void {
    this._aborted = true;
    this._signal?.dispatchEvent(new Event('abort'));
    this.destroy();
  }

  setNoDelay(noDelay?: boolean): this {
    // No-op in browser
    return this;
  }

  setSocketKeepAlive(enable?: boolean, initialDelay?: number): this {
    // No-op in browser
    return this;
  }

  setTimeout(msecs: number, callback?: () => void): this {
    this._timeout = msecs;
    if (callback) {
      this.on('timeout', callback);
    }
    return this;
  }

  flushHeaders(): void {
    super.flushHeaders();
    // If no body was written, send the request now
    if (this._chunks.length === 0) {
      this._send().catch(err => this.emit('error', err));
    }
  }
}

// ============================================================================
// Agent
// ============================================================================

export class Agent extends EventEmitter {
  maxSockets: number = Infinity;
  maxFreeSockets: number = 256;
  keepAlive: boolean = true;
  keepAliveMsecs: number = 1000;
  timeout?: number;
  freeSockets: Record<string, Socket[]> = {};
  sockets: Record<string, Socket[]> = {};
  requests: Record<string, ClientRequest[]> = {};

  constructor(options?: {
    keepAlive?: boolean;
    keepAliveMsecs?: number;
    maxSockets?: number;
    maxFreeSockets?: number;
    timeout?: number;
  }) {
    super();

    if (options) {
      if (options.keepAlive !== undefined) this.keepAlive = options.keepAlive;
      if (options.keepAliveMsecs !== undefined) this.keepAliveMsecs = options.keepAliveMsecs;
      if (options.maxSockets !== undefined) this.maxSockets = options.maxSockets;
      if (options.maxFreeSockets !== undefined) this.maxFreeSockets = options.maxFreeSockets;
      if (options.timeout !== undefined) this.timeout = options.timeout;
    }
  }

  destroy(): void {
    // Clean up all sockets
    for (const key of Object.keys(this.sockets)) {
      for (const socket of this.sockets[key]) {
        socket.destroy();
      }
    }
    for (const key of Object.keys(this.freeSockets)) {
      for (const socket of this.freeSockets[key]) {
        socket.destroy();
      }
    }
    this.sockets = {};
    this.freeSockets = {};
    this.requests = {};
  }
}

// Default agent
const defaultAgent = new Agent();

// ============================================================================
// HTTP Server
// ============================================================================

export type RequestListener = (req: IncomingMessage, res: ServerResponse) => void;

export interface HttpServerOptions {
  IncomingMessage?: typeof IncomingMessage;
  ServerResponse?: typeof ServerResponse;
  maxHeaderSize?: number;
  insecureHTTPParser?: boolean;
  requestTimeout?: number;
  headersTimeout?: number;
  keepAliveTimeout?: number;
  connectionsCheckingInterval?: number;
}

export class Server extends NetServer {
  private _requestListener?: RequestListener;
  private _httpOptions: HttpServerOptions;

  constructor(options?: HttpServerOptions | RequestListener, requestListener?: RequestListener) {
    if (typeof options === 'function') {
      requestListener = options;
      options = {};
    }

    super({
      allowHalfOpen: false,
      noDelay: true,
    });

    this._httpOptions = options || {};
    this._requestListener = requestListener;

    if (this._requestListener) {
      this.on('request', this._requestListener);
    }

    // Listen for HTTP requests from SW bridge
    this._setupSWBridge();
  }

  private _setupSWBridge(): void {
    // Register this server to receive SW bridge requests
    // This is called when the server starts listening
    const originalListen = this.listen.bind(this);

    this.listen = (...args: any[]) => {
      const result = originalListen(...args);

      // Set up message listener for SW bridge
      if (typeof globalThis !== 'undefined' && globalThis.addEventListener) {
        globalThis.addEventListener('message', (event: MessageEvent) => {
          if (event.data?.type === 'VTP_SERVER_REQUEST') {
            this._handleSWRequest(event);
          }
        });
      }

      return result;
    };
  }

  private _handleSWRequest(event: MessageEvent): void {
    const { method, url, headers, body, requestId } = event.data;
    const port = event.ports?.[0];

    if (!port) return;

    // Parse the URL to check if this server should handle it
    const parsedUrl = new URL(url, 'http://localhost');
    const serverAddr = this.address();

    // Check if this request is for this server
    // For virtual server, we handle all requests with the prefix
    if (!parsedUrl.pathname.startsWith('/__vtp_server__')) {
      return;
    }

    // Strip the virtual server prefix
    const localPath = parsedUrl.pathname.replace('/__vtp_server__', '') || '/';

    // Create IncomingMessage
    const req = new IncomingMessage();
    req.method = method;
    req.url = localPath + parsedUrl.search;
    req.headers = headers || {};
    req.httpVersion = '1.1';

    // Create ServerResponse with callback to send back through port
    const res = new ServerResponse(req, (responseData) => {
      port.postMessage(responseData);
    });

    // Emit the request event
    this.emit('request', req, res);
  }
}

// ============================================================================
// Client API
// ============================================================================

export function request(url: string | RequestOptions, callback?: (res: IncomingMessage) => void): ClientRequest {
  let options: RequestOptions;

  if (typeof url === 'string') {
    const parsed = new URL(url);
    options = {
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      host: parsed.host,
      port: parsed.port ? parseInt(parsed.port) : (parsed.protocol === 'https:' ? 443 : 80),
      method: 'GET',
      path: parsed.pathname + parsed.search,
      auth: parsed.username ? `${parsed.username}:${parsed.password}` : undefined,
    };
  } else {
    options = url;
  }

  return new ClientRequest(options, callback);
}

export function get(url: string | RequestOptions, callback?: (res: IncomingMessage) => void): ClientRequest {
  const options = typeof url === 'string' ? { path: url } : url;
  options.method = 'GET';
  const req = request(options, callback);
  req.end();
  return req;
}

export function createServer(options?: HttpServerOptions | RequestListener, requestListener?: RequestListener): Server {
  return new Server(options, requestListener);
}

// ============================================================================
// Module Exports
// ============================================================================

export function createHttpModule(): any {
  return {
    // Classes
    IncomingMessage,
    OutgoingMessage,
    ServerResponse,
    ClientRequest,
    Agent,
    Server,

    // Factory functions
    createServer,
    request,
    get,

    // Constants
    STATUS_CODES,
    METHODS: ['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'CONNECT', 'OPTIONS', 'TRACE', 'PATCH'],
    maxHeaderSize: 16384,
    globalAgent: defaultAgent,
  };
}
