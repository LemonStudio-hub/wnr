/**
 * Service Worker Bridge
 *
 * Manages communication between the main thread and the Service Worker
 * for virtual server request handling. Uses MessageChannel for async
 * bidirectional communication.
 */

import { EventEmitter } from './builtins/events';

// ============================================================================
// Types
// ============================================================================

export interface ServerRequest {
  id: string;
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
  timestamp: number;
}

export interface ServerResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface BridgeOptions {
  prefix?: string;
  debug?: boolean;
  requestTimeout?: number;
}

// ============================================================================
// Global State
// ============================================================================

// Use a unique key to avoid conflicts
const GLOBAL_REGISTRY_KEY = '__vtp_server_registry__';
const GLOBAL_BRIDGE_KEY = '__vtp_sw_bridge__';

// Ensure global objects exist
function getGlobal(): any {
  if (typeof globalThis !== 'undefined') return globalThis;
  if (typeof self !== 'undefined') return self;
  if (typeof window !== 'undefined') return window;
  return {};
}

// ============================================================================
// Server Entry
// ============================================================================

export interface ServerEntry {
  id: string;
  prefix: string;
  handler: (req: any, res: any) => void;
  server: any;
}

// ============================================================================
// ServiceWorkerBridge
// ============================================================================

export class ServiceWorkerBridge extends EventEmitter {
  private _connected: boolean = false;
  private _port: MessagePort | null = null;
  private _options: Required<BridgeOptions>;
  private _pendingRequests: Map<string, {
    resolve: (response: ServerResponse) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
  }> = new Map();

  constructor(options?: BridgeOptions) {
    super();

    this._options = {
      prefix: options?.prefix ?? '/__vtp_server__',
      debug: options?.debug ?? false,
      requestTimeout: options?.requestTimeout ?? 30000,
    };
  }

  // Connect to the Service Worker
  async connect(): Promise<void> {
    if (this._connected) return;

    const g = getGlobal();

    // Check if we're in a browser context with service worker support
    if (!g.navigator?.serviceWorker) {
      this._log('Service Worker not available');
      return;
    }

    try {
      // Wait for the service worker to be ready
      const registration = await g.navigator.serviceWorker.ready;

      if (!registration.active) {
        this._log('No active Service Worker');
        return;
      }

      // Set up message listener
      g.navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
        this._handleMessage(event);
      });

      this._connected = true;
      this.emit('connected');
      this._log('Connected to Service Worker');
    } catch (err) {
      this._log('Failed to connect to Service Worker:', err);
      this.emit('error', err);
    }
  }

  // Disconnect from the Service Worker
  disconnect(): void {
    this._connected = false;
    this._port = null;

    // Reject all pending requests
    for (const [id, pending] of this._pendingRequests) {
      clearTimeout(pending.timeout);
      pending.reject(new Error('Bridge disconnected'));
    }
    this._pendingRequests.clear();

    this.emit('disconnected');
  }

  // Handle incoming messages from the Service Worker
  private _handleMessage(event: MessageEvent): void {
    const data = event.data;

    if (!data || data.type !== 'VTP_SERVER_REQUEST') {
      return;
    }

    const { method, url, headers, body, requestId } = data;
    const port = event.ports?.[0];

    if (!port) {
      this._log('No MessagePort in request');
      return;
    }

    this._log('Received request:', method, url);

    // Create a unique request ID if not provided
    const reqId = requestId || this._generateRequestId();

    // Emit the request for any listeners
    this.emit('request', {
      id: reqId,
      method,
      url,
      headers: headers || {},
      body,
      timestamp: Date.now(),
    });

    // Route to the appropriate server
    this._routeRequest(reqId, method, url, headers, body, port);
  }

  // Route a request to the appropriate server
  private _routeRequest(
    requestId: string,
    method: string,
    url: string,
    headers: Record<string, string>,
    body: string | undefined,
    port: MessagePort
  ): void {
    const g = getGlobal();
    const registry: ServerEntry[] = g[GLOBAL_REGISTRY_KEY] || [];

    // Parse the URL to determine which server should handle it
    const parsedUrl = new URL(url, 'http://localhost');
    const path = parsedUrl.pathname;

    // Find a matching server
    let matchedServer: ServerEntry | null = null;

    for (const entry of registry) {
      if (path.startsWith(entry.prefix)) {
        matchedServer = entry;
        break;
      }
    }

    if (!matchedServer) {
      // No server found, send 404
      port.postMessage({
        status: 404,
        headers: { 'Content-Type': 'text/plain' },
        body: 'Not Found',
      });
      return;
    }

    // Create a mock IncomingMessage and ServerResponse
    // The server's handler will use these to process the request
    const localPath = path.replace(matchedServer.prefix, '') || '/';

    // Create a response resolver that sends back through the port
    const resolveResponse = (responseData: ServerResponse) => {
      port.postMessage(responseData);
    };

    // Call the server's handler
    // We need to create proper req/res objects that the handler expects
    try {
      // The handler expects (req, res) where:
      // req has: method, url, headers, on('data'), on('end')
      // res has: statusCode, setHeader(), writeHead(), write(), end()

      const req = this._createMockRequest(method, localPath + parsedUrl.search, headers, body);
      const res = this._createMockResponse(resolveResponse);

      matchedServer.handler(req, res);
    } catch (err) {
      this._log('Error handling request:', err);
      port.postMessage({
        status: 500,
        headers: { 'Content-Type': 'text/plain' },
        body: 'Internal Server Error',
      });
    }
  }

  // Create a mock IncomingMessage for the handler
  private _createMockRequest(
    method: string,
    url: string,
    headers: Record<string, string>,
    body?: string
  ): any {
    const req = new EventEmitter();
    const chunks: Uint8Array[] = [];

    // Add request properties
    (req as any).method = method;
    (req as any).url = url;
    (req as any).headers = headers || {};
    (req as any).httpVersion = '1.1';
    (req as any).rawHeaders = [];

    // Add headers to rawHeaders
    for (const [key, value] of Object.entries(headers || {})) {
      (req as any).rawHeaders.push(key, value);
    }

    // If there's a body, simulate data events
    if (body) {
      setTimeout(() => {
        req.emit('data', Buffer.from(body));
        req.emit('end');
      }, 0);
    } else {
      setTimeout(() => {
        req.emit('end');
      }, 0);
    }

    return req;
  }

  // Create a mock ServerResponse for the handler
  private _createMockResponse(resolveResponse: (data: ServerResponse) => void): any {
    const res = new EventEmitter();
    let statusCode = 200;
    let statusMessage = '';
    const headers: Record<string, string> = {};
    const chunks: string[] = [];
    let headersSent = false;
    let finished = false;

    const sendResponse = () => {
      if (finished) return;
      finished = true;

      resolveResponse({
        status: statusCode,
        headers,
        body: chunks.join(''),
      });
    };

    // Response methods
    (res as any).statusCode = 200;
    (res as any).statusMessage = '';
    (res as any).headersSent = false;

    (res as any).writeHead = (code: number, msg?: string | Record<string, string>, hdrs?: Record<string, string>) => {
      statusCode = code;
      (res as any).statusCode = code;

      if (typeof msg === 'string') {
        statusMessage = msg;
      } else if (typeof msg === 'object') {
        hdrs = msg;
      }

      if (hdrs) {
        Object.assign(headers, hdrs);
      }

      headersSent = true;
      (res as any).headersSent = true;
      return res;
    };

    (res as any).setHeader = (name: string, value: string) => {
      headers[name.toLowerCase()] = value;
      return res;
    };

    (res as any).getHeader = (name: string) => {
      return headers[name.toLowerCase()];
    };

    (res as any).removeHeader = (name: string) => {
      delete headers[name.toLowerCase()];
    };

    (res as any).write = (chunk: any, encoding?: string) => {
      if (finished) return false;
      chunks.push(typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk));
      return true;
    };

    (res as any).end = (chunk?: any, encoding?: string) => {
      if (chunk !== undefined && chunk !== null) {
        chunks.push(typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk));
      }

      // Set default content-type if not set
      if (!headers['content-type']) {
        headers['content-type'] = 'text/plain';
      }

      sendResponse();
      res.emit('finish');
    };

    (res as any).json = (data: any) => {
      if (!headers['content-type']) {
        headers['content-type'] = 'application/json';
      }
      chunks.push(JSON.stringify(data));
      sendResponse();
      res.emit('finish');
    };

    (res as any).redirect = (url: string) => {
      statusCode = 302;
      headers['location'] = url;
      sendResponse();
      res.emit('finish');
    };

    return res;
  }

  private _generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private _log(...args: any[]): void {
    if (this._options.debug) {
      console.log('[SWBridge]', ...args);
    }
  }
}

// ============================================================================
// Server Registry
// ============================================================================

export class ServerRegistry {
  private _servers: Map<string, ServerEntry> = new Map();
  private _bridge: ServiceWorkerBridge;
  private _initialized: boolean = false;

  constructor(bridge?: ServiceWorkerBridge) {
    this._bridge = bridge || new ServiceWorkerBridge();
  }

  // Initialize the registry and connect to SW
  async initialize(): Promise<void> {
    if (this._initialized) return;

    // Store in global scope for SW bridge access
    const g = getGlobal();
    g[GLOBAL_REGISTRY_KEY] = [];
    g[GLOBAL_BRIDGE_KEY] = this._bridge;

    await this._bridge.connect();
    this._initialized = true;
  }

  // Register a server
  register(server: any, prefix: string, handler: (req: any, res: any) => void): ServerEntry {
    const id = `server_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const entry: ServerEntry = {
      id,
      prefix,
      handler,
      server,
    };

    this._servers.set(id, entry);

    // Update global registry
    const g = getGlobal();
    const registry: ServerEntry[] = g[GLOBAL_REGISTRY_KEY] || [];
    registry.push(entry);
    g[GLOBAL_REGISTRY_KEY] = registry;

    return entry;
  }

  // Unregister a server
  unregister(id: string): void {
    this._servers.delete(id);

    // Update global registry
    const g = getGlobal();
    const registry: ServerEntry[] = g[GLOBAL_REGISTRY_KEY] || [];
    const index = registry.findIndex(e => e.id === id);
    if (index !== -1) {
      registry.splice(index, 1);
    }
  }

  // Get all registered servers
  get servers(): ServerEntry[] {
    return Array.from(this._servers.values());
  }

  // Get the bridge
  get bridge(): ServiceWorkerBridge {
    return this._bridge;
  }

  // Shutdown the registry
  shutdown(): void {
    this._servers.clear();
    this._bridge.disconnect();

    const g = getGlobal();
    g[GLOBAL_REGISTRY_KEY] = [];
    g[GLOBAL_BRIDGE_KEY] = null;

    this._initialized = false;
  }
}

// ============================================================================
// Singleton instances
// ============================================================================

let _bridge: ServiceWorkerBridge | null = null;
let _registry: ServerRegistry | null = null;

export function getServiceWorkerBridge(options?: BridgeOptions): ServiceWorkerBridge {
  if (!_bridge) {
    _bridge = new ServiceWorkerBridge(options);
  }
  return _bridge;
}

export function getServerRegistry(options?: BridgeOptions): ServerRegistry {
  if (!_registry) {
    _registry = new ServerRegistry(getServiceWorkerBridge(options));
  }
  return _registry;
}

export function createServiceWorkerBridge(options?: BridgeOptions): ServiceWorkerBridge {
  return new ServiceWorkerBridge(options);
}

export function createServerRegistry(options?: BridgeOptions): ServerRegistry {
  return new ServerRegistry(createServiceWorkerBridge(options));
}
