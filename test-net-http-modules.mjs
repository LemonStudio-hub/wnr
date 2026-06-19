#!/usr/bin/env node

/**
 * Test script for net and http modules
 *
 * Tests the browser-compatible implementations of net.Socket, net.Server,
 * http.IncomingMessage, http.ServerResponse, http.ClientRequest, http.Server
 */

import { EventEmitter } from 'events';

// Inline implementations for testing (mirrors the TypeScript sources)

// ============================================================================
// Stream Implementation
// ============================================================================

class Stream extends EventEmitter {
  constructor() {
    super();
    this.readable = true;
    this.writable = true;
  }
  pipe(dest) {
    this.on('data', (chunk) => {
      if (!dest.write(chunk)) {
        this.pause();
      }
    });
    dest.on('drain', () => this.resume());
    this.on('end', () => dest.end());
    return dest;
  }
}

class Readable extends Stream {
  constructor(options = {}) {
    super();
    this.readable = true;
    this._readableState = { buffer: [], length: 0, ended: false, flowing: false };
  }
  read(size) {
    const state = this._readableState;
    if (state.buffer.length === 0) {
      if (state.ended) return null;
      return undefined;
    }
    return state.buffer.shift();
  }
  push(chunk) {
    if (chunk === null) {
      this._readableState.ended = true;
      process.nextTick(() => this.emit('end'));
      return true;
    }
    this._readableState.buffer.push(chunk);
    this._readableState.length++;
    this.emit('readable');
    if (this._readableState.flowing) {
      this.emit('data', chunk);
    }
    return true;
  }
  pause() {
    this._readableState.flowing = false;
    return this;
  }
  resume() {
    this._readableState.flowing = true;
    const state = this._readableState;
    while (state.buffer.length > 0) {
      this.emit('data', state.buffer.shift());
    }
    return this;
  }
  on(event, listener) {
    if (event === 'data') {
      this._readableState.flowing = true;
    }
    return super.on(event, listener);
  }
  destroy(error) {
    this._readableState.ended = true;
    if (error) this.emit('error', error);
    this.emit('close');
    return this;
  }
}

class Writable extends Stream {
  constructor(options = {}) {
    super();
    this.writable = true;
    this._writableState = { writing: false, ended: false, finished: false, buffer: [] };
  }
  write(chunk, encoding, callback) {
    if (this._writableState.ended) {
      const err = new Error('write after end');
      if (callback) callback(err);
      return false;
    }
    this._writableState.buffer.push(chunk);
    process.nextTick(() => {
      this.emit('data-written', chunk);
      if (callback) callback();
    });
    return true;
  }
  end(chunk, encoding, callback) {
    if (chunk) this.write(chunk, encoding);
    this._writableState.ended = true;
    process.nextTick(() => {
      this._writableState.finished = true;
      this.emit('finish');
      if (callback) callback();
    });
    return this;
  }
  destroy(error) {
    this._writableState.ended = true;
    if (error) this.emit('error', error);
    this.emit('close');
    return this;
  }
}

class Duplex extends Readable {
  constructor(options = {}) {
    super(options);
    this.writable = true;
    this._writableState = { writing: false, ended: false, finished: false, buffer: [] };
  }
  write(chunk, encoding, callback) {
    this._writableState.buffer.push(chunk);
    process.nextTick(() => {
      this.emit('data-written', chunk);
      if (callback) callback();
    });
    return true;
  }
  end(chunk, encoding, callback) {
    if (chunk) this.write(chunk, encoding);
    this._writableState.ended = true;
    process.nextTick(() => {
      this._writableState.finished = true;
      this.emit('finish');
      if (callback) callback();
    });
    return this;
  }
}

// ============================================================================
// Net Module Implementation
// ============================================================================

const serverRegistry = new Map();

class Socket extends Duplex {
  constructor(options = {}) {
    super(options);
    this.remoteAddress = undefined;
    this.remotePort = undefined;
    this.localAddress = undefined;
    this.localPort = undefined;
    this.connecting = false;
    this.pending = true;
    this.readyState = 'closed';
    this.bytesRead = 0;
    this.bytesWritten = 0;
    this.destroyed = false;
    this._virtualPipe = false;
    this._writeBuffer = [];
    this._timeout = 0;
    this._keepAlive = false;
    this._noDelay = false;
  }

  connect(options, host) {
    const port = typeof options === 'number' ? options : options.port;
    const hostname = typeof options === 'object' ? (options.host ?? 'localhost') : (host ?? 'localhost');
    this.connecting = true;
    this.pending = true;
    this.readyState = 'opening';

    // Try virtual connection for localhost
    if (this._isLocalConnection(hostname, port)) {
      this._connectVirtual(port);
    } else {
      // For test purposes, emit error for non-local connections
      setTimeout(() => {
        this.emit('error', new Error('External WebSocket connections not available in test'));
      }, 0);
    }
    return this;
  }

  _isLocalConnection(host, port) {
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0';
    // Check both localhost and 0.0.0.0 variants
    return isLocal && (serverRegistry.has(`localhost:${port}`) || serverRegistry.has(`0.0.0.0:${port}`));
  }

  _connectVirtual(port) {
    this._virtualPipe = true;
    // Try both localhost and 0.0.0.0
    const serverKey = serverRegistry.has(`localhost:${port}`) ? `localhost:${port}` : `0.0.0.0:${port}`;
    const server = serverRegistry.get(serverKey);
    if (!server) {
      this._destroy(new Error(`ECONNREFUSED: Connection refused to localhost:${port}`));
      return;
    }
    setTimeout(() => {
      this.connecting = false;
      this.pending = false;
      this.readyState = 'open';
      this.localAddress = '127.0.0.1';
      this.localPort = Math.floor(Math.random() * 64512) + 1024;
      this.remoteAddress = '127.0.0.1';
      this.remotePort = port;
      server._handleConnection(this);
      this.emit('connect');
      this.emit('ready');
    }, 0);
  }

  setKeepAlive(enable, initialDelay) {
    this._keepAlive = enable ?? true;
    return this;
  }

  setNoDelay(noDelay) {
    this._noDelay = noDelay ?? true;
    return this;
  }

  setTimeout(timeout, callback) {
    this._timeout = timeout;
    if (callback) this.on('timeout', callback);
    return this;
  }

  _destroy(error, callback) {
    this.destroyed = true;
    this.readyState = 'closed';
    this.connecting = false;
    this.pending = false;
    if (error) this.emit('error', error);
    this.emit('close', error ? true : false);
    if (callback) callback(error);
    return this;
  }
}

class Server extends EventEmitter {
  constructor(options = {}, connectionListener) {
    super();
    if (typeof options === 'function') {
      connectionListener = options;
      options = {};
    }
    this.listening = false;
    this.maxConnections = 0;
    this.connections = 0;
    this.address = null;
    this._port = 0;
    this._host = '0.0.0.0';
    this._allowHalfOpen = options?.allowHalfOpen ?? false;
    this._pauseOnConnect = options?.pauseOnConnect ?? false;
    this._sockets = new Set();
    this._serverKey = '';
    if (connectionListener) this.on('connection', connectionListener);
  }

  listen(...args) {
    let port = 0, host = '0.0.0.0', callback;
    if (typeof args[0] === 'object' && args[0] !== null) {
      port = args[0].port ?? 0;
      host = args[0].host ?? '0.0.0.0';
      callback = typeof args[1] === 'function' ? args[1] : undefined;
    } else {
      port = typeof args[0] === 'number' ? args[0] : 0;
      if (typeof args[1] === 'string') {
        host = args[1];
        callback = typeof args[2] === 'function' ? args[2] : undefined;
      } else {
        callback = typeof args[1] === 'function' ? args[1] : undefined;
      }
    }
    this._port = port;
    this._host = host;
    this._serverKey = `${host}:${port}`;
    serverRegistry.set(this._serverKey, this);
    this.listening = true;
    this.address = { port, family: 'IPv4', address: host };
    setTimeout(() => {
      this.emit('listening');
      if (callback) callback();
    }, 0);
    return this;
  }

  close(callback) {
    if (!this.listening) {
      const err = new Error('Server is not running');
      if (callback) callback(err);
      return this;
    }
    serverRegistry.delete(this._serverKey);
    for (const socket of this._sockets) socket.destroy();
    this._sockets.clear();
    this.listening = false;
    this.address = null;
    setTimeout(() => {
      this.emit('close');
      if (callback) callback();
    }, 0);
    return this;
  }

  _handleConnection(socket) {
    this._sockets.add(socket);
    this.connections++;
    socket.on('close', () => {
      this._sockets.delete(socket);
      this.connections--;
    });
    if (this._pauseOnConnect) socket.pause();
    this.emit('connection', socket);
  }

  _handleHTTPRequest(req, res) {
    this.emit('request', req, res);
  }
}

function createConnection(options, host) {
  const socket = new Socket();
  return socket.connect(options, host);
}

function createServer(options, connectionListener) {
  return new Server(options, connectionListener);
}

// ============================================================================
// HTTP Module Implementation
// ============================================================================

const STATUS_CODES = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  301: 'Moved Permanently',
  302: 'Found',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  500: 'Internal Server Error',
};

class IncomingMessage extends Readable {
  constructor(options) {
    super(options);
    this.method = undefined;
    this.url = undefined;
    this.headers = {};
    this.rawHeaders = [];
    this.statusCode = undefined;
    this.statusMessage = undefined;
    this.httpVersion = '1.1';
    this.socket = null;
    this.complete = false;
    this.aborted = false;
  }
  setTimeout(msecs, callback) {
    if (callback) this.on('timeout', callback);
    return this;
  }
}

class OutgoingMessage extends Writable {
  constructor() {
    super();
    this._headers = {};
    this._headerNames = {};
    this._headersSent = false;
    this._hasBody = true;
    this.finished = false;
    this.sendDate = true;
  }
  setHeader(name, value) {
    const key = name.toLowerCase();
    this._headerNames[key] = name;
    this._headers[key] = Array.isArray(value) ? value.join('; ') : String(value);
    return this;
  }
  getHeader(name) {
    return this._headers[name.toLowerCase()];
  }
  removeHeader(name) {
    const key = name.toLowerCase();
    delete this._headers[key];
    delete this._headerNames[key];
  }
  hasHeader(name) {
    return name.toLowerCase() in this._headers;
  }
  flushHeaders() {
    this._headersSent = true;
  }
  get headersSent() {
    return this._headersSent;
  }
}

class ServerResponse extends OutgoingMessage {
  constructor(req, resolveResponse) {
    super();
    this.statusCode = 200;
    this.statusMessage = '';
    this._req = req;
    this._chunks = [];
    this._resolveResponse = resolveResponse;
    this.setHeader('Connection', 'close');
    this.setHeader('Date', new Date().toUTCString());
  }
  writeHead(statusCode, statusMessage, headers) {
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
  write(chunk, encoding, callback) {
    this._headersSent = true;
    this._chunks.push(String(chunk));
    if (callback) callback();
    return true;
  }
  end(chunk, encoding, callback) {
    if (chunk !== undefined && chunk !== null) {
      this._chunks.push(String(chunk));
    }
    this.finished = true;
    this._headersSent = true;
    const body = this._chunks.join('');
    if (this._resolveResponse) {
      this._resolveResponse({
        status: this.statusCode,
        headers: this._headers,
        body,
      });
    }
    this.emit('finish');
    if (callback) callback();
    return this;
  }
}

class ClientRequest extends OutgoingMessage {
  constructor(options, callback) {
    super();
    this.method = (options.method || 'GET').toUpperCase();
    this.path = options.path || '/';
    this.host = options.host || options.hostname || 'localhost';
    this.hostname = options.hostname || options.host || 'localhost';
    this.port = options.port || (options.protocol === 'https:' ? 443 : 80);
    this.protocol = options.protocol || 'http:';
    this.auth = options.auth;
    this._chunks = [];
    this._callback = callback;
    if (callback) this.on('response', callback);
  }
  write(chunk, encoding, callback) {
    this._chunks.push(String(chunk));
    if (callback) callback();
    return true;
  }
  end(chunk, encoding, callback) {
    if (chunk) this._chunks.push(String(chunk));
    this.emit('finish');
    if (callback) callback();
    return this;
  }
  abort() {
    this.emit('abort');
    this.destroy();
  }
}

class Agent extends EventEmitter {
  constructor(options = {}) {
    super();
    this.maxSockets = options.maxSockets ?? Infinity;
    this.keepAlive = options.keepAlive ?? true;
    this.keepAliveMsecs = options.keepAliveMsecs ?? 1000;
  }
}

class HttpServer extends Server {
  constructor(options = {}, requestListener) {
    if (typeof options === 'function') {
      requestListener = options;
      options = {};
    }
    super(options);
    if (requestListener) this.on('request', requestListener);
  }
}

function httpRequest(url, callback) {
  let options;
  if (typeof url === 'string') {
    const parsed = new URL(url);
    options = {
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      host: parsed.host,
      port: parsed.port ? parseInt(parsed.port) : 80,
      method: 'GET',
      path: parsed.pathname + parsed.search,
    };
  } else {
    options = url;
  }
  return new ClientRequest(options, callback);
}

function httpGet(url, callback) {
  const options = typeof url === 'string' ? { path: url } : url;
  options.method = 'GET';
  const req = httpRequest(options, callback);
  req.end();
  return req;
}

// ============================================================================
// Test Runner
// ============================================================================

let passed = 0;
let failed = 0;
const errors = [];

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`  ✅ ${message}`);
  } else {
    failed++;
    errors.push(message);
    console.log(`  ❌ ${message}`);
  }
}

function assertEqual(actual, expected, message) {
  const pass = actual === expected;
  if (pass) {
    passed++;
    console.log(`  ✅ ${message}`);
  } else {
    failed++;
    errors.push(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    console.log(`  ❌ ${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertDeepEqual(actual, expected, message) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (pass) {
    passed++;
    console.log(`  ✅ ${message}`);
  } else {
    failed++;
    errors.push(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    console.log(`  ❌ ${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

// ============================================================================
// Test Suites
// ============================================================================

console.log('\n═══════════════════════════════════════');
console.log('  net Module Tests');
console.log('═══════════════════════════════════════\n');

// Test 1: Socket creation
console.log('📋 Test: Socket creation');
{
  const socket = new Socket();
  assert(socket instanceof Duplex, 'Socket extends Duplex');
  assertEqual(socket.readyState, 'closed', 'Initial readyState is closed');
  assertEqual(socket.connecting, false, 'Initially not connecting');
  assertEqual(socket.pending, true, 'Initially pending');
  assertEqual(socket.destroyed, false, 'Initially not destroyed');
  assertEqual(socket.bytesRead, 0, 'Initial bytesRead is 0');
  assertEqual(socket.bytesWritten, 0, 'Initial bytesWritten is 0');
}

// Test 2: Socket methods
console.log('\n📋 Test: Socket methods');
{
  const socket = new Socket();
  const result = socket.setKeepAlive(true, 5000);
  assert(result === socket, 'setKeepAlive returns socket (chainable)');
  assertEqual(socket._keepAlive, true, 'KeepAlive is set');

  const result2 = socket.setNoDelay(true);
  assert(result2 === socket, 'setNoDelay returns socket (chainable)');
  assertEqual(socket._noDelay, true, 'NoDelay is set');

  let timeoutCalled = false;
  socket.setTimeout(100, () => { timeoutCalled = true; });
  assertEqual(socket._timeout, 100, 'Timeout is set');
}

// Test 3: Server creation
console.log('\n📋 Test: Server creation');
{
  const server = new Server();
  assert(server instanceof EventEmitter, 'Server extends EventEmitter');
  assertEqual(server.listening, false, 'Initially not listening');
  assertEqual(server.connections, 0, 'Initial connections is 0');
  assertEqual(server.address, null, 'Initial address is null');
}

// Test 4: Server listen
console.log('\n📋 Test: Server listen');
{
  const server = new Server();
  let listeningCalled = false;

  server.on('listening', () => { listeningCalled = true; });
  server.listen(3000, 'localhost');

  assertEqual(server.listening, true, 'Server is listening');
  assertDeepEqual(server.address, { port: 3000, family: 'IPv4', address: 'localhost' }, 'Address is correct');
  assert(serverRegistry.has('localhost:3000'), 'Server registered in registry');

  // Wait for async listening event
  setTimeout(() => {
    assert(listeningCalled, 'Listening event emitted');
    server.close();
  }, 10);
}

// Test 5: Server with connection listener
console.log('\n📋 Test: Server with connection listener');
{
  let connectionReceived = false;
  const server = new Server((socket) => {
    connectionReceived = true;
    assert(socket instanceof Socket, 'Connection handler receives Socket');
  });

  server.listen(3001);

  // Create a client connection
  setTimeout(() => {
    const client = createConnection({ port: 3001, host: 'localhost' });

    client.on('connect', () => {
      assert(true, 'Client connected');
      assertEqual(client.readyState, 'open', 'Client readyState is open');
      assertEqual(client.remotePort, 3001, 'Remote port is correct');
      assert(connectionReceived, 'Server connection handler called');

      client.destroy();
      server.close();
    });
  }, 10);
}

// Test 6: createConnection
console.log('\n📋 Test: createConnection');
{
  const server = new Server();
  server.listen(3002);

  setTimeout(() => {
    const socket = createConnection({ port: 3002, host: 'localhost' });
    assert(socket instanceof Socket, 'createConnection returns Socket');
    assertEqual(socket.connecting, true, 'Socket is connecting');

    socket.on('connect', () => {
      assertEqual(socket.connecting, false, 'Socket connected');
      socket.destroy();
      server.close();
    });
  }, 10);
}

console.log('\n═══════════════════════════════════════');
console.log('  http Module Tests');
console.log('═══════════════════════════════════════\n');

// Test 7: IncomingMessage
console.log('📋 Test: IncomingMessage');
{
  const req = new IncomingMessage();
  assert(req instanceof Readable, 'IncomingMessage extends Readable');
  assertEqual(req.httpVersion, '1.1', 'Default httpVersion');
  assertDeepEqual(req.headers, {}, 'Default empty headers');
  assertEqual(req.complete, false, 'Default complete is false');
}

// Test 8: ServerResponse
console.log('\n📋 Test: ServerResponse');
{
  const req = new IncomingMessage();
  let responseData = null;
  const res = new ServerResponse(req, (data) => { responseData = data; });

  assert(res instanceof OutgoingMessage, 'ServerResponse extends OutgoingMessage');
  assertEqual(res.statusCode, 200, 'Default status code');

  res.setHeader('X-Custom', 'test');
  assertEqual(res.getHeader('X-Custom'), 'test', 'setHeader/getHeader works');
  assert(res.hasHeader('X-Custom'), 'hasHeader returns true');
  assert(!res.hasHeader('X-Missing'), 'hasHeader returns false for missing');
}

// Test 9: ServerResponse writeHead
console.log('\n📋 Test: ServerResponse writeHead');
{
  const req = new IncomingMessage();
  let responseData = null;
  const res = new ServerResponse(req, (data) => { responseData = data; });

  res.writeHead(201, { 'X-Status': 'created' });
  assertEqual(res.statusCode, 201, 'writeHead sets status code');
  assertEqual(res.getHeader('X-Status'), 'created', 'writeHead sets headers');
}

// Test 10: ServerResponse write and end
console.log('\n📋 Test: ServerResponse write and end');
{
  const req = new IncomingMessage();
  let responseData = null;
  const res = new ServerResponse(req, (data) => { responseData = data; });

  res.write('Hello, ');
  res.end('World!');

  assert(responseData !== null, 'Response data received');
  assertEqual(responseData.status, 200, 'Response status is 200');
  assertEqual(responseData.body, 'Hello, World!', 'Response body is correct');
}

// Test 11: ClientRequest
console.log('\n📋 Test: ClientRequest');
{
  let responseReceived = false;
  const req = new ClientRequest({ method: 'GET', path: '/test' }, (res) => {
    responseReceived = true;
    assert(res instanceof IncomingMessage, 'Callback receives IncomingMessage');
  });

  assert(req instanceof OutgoingMessage, 'ClientRequest extends OutgoingMessage');
  assertEqual(req.method, 'GET', 'Method is GET');
  assertEqual(req.path, '/test', 'Path is /test');
  assertEqual(req.host, 'localhost', 'Default host');
}

// Test 12: ClientRequest with URL string
console.log('\n📋 Test: ClientRequest with URL');
{
  const req = httpRequest('http://example.com:8080/api/test', (res) => {});
  assertEqual(req.method, 'GET', 'Method is GET');
  assertEqual(req.hostname, 'example.com', 'Hostname parsed');
  assertEqual(req.port, 8080, 'Port parsed');
  assertEqual(req.path, '/api/test', 'Path parsed');
}

// Test 13: httpGet
console.log('\n📋 Test: httpGet');
{
  const req = httpGet('/api/data', (res) => {});
  assertEqual(req.method, 'GET', 'httpGet sets GET method');
  assertEqual(req.path, '/api/data', 'httpGet sets path');
}

// Test 14: Agent
console.log('\n📋 Test: Agent');
{
  const agent = new Agent({ keepAlive: true, maxSockets: 5 });
  assert(agent instanceof EventEmitter, 'Agent extends EventEmitter');
  assertEqual(agent.maxSockets, 5, 'maxSockets set');
  assertEqual(agent.keepAlive, true, 'keepAlive set');
}

// Test 15: HttpServer with request handler
console.log('\n📋 Test: HttpServer with request handler');
{
  let requestHandled = false;
  const server = new HttpServer((req, res) => {
    requestHandled = true;
    assertEqual(req.method, 'GET', 'Request method is GET');
    assertEqual(req.url, '/api/test', 'Request URL is /api/test');
    assertEqual(req.headers['content-type'], 'application/json', 'Request headers set');

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'OK' }));
  });

  server.listen(8080);

  // Simulate a request
  setTimeout(() => {
    const req = new IncomingMessage();
    req.method = 'GET';
    req.url = '/api/test';
    req.headers = { 'content-type': 'application/json' };

    let responseData = null;
    const res = new ServerResponse(req, (data) => { responseData = data; });

    server.emit('request', req, res);

    setTimeout(() => {
      assert(requestHandled, 'Request handler called');
      assert(responseData !== null, 'Response sent');
      assertEqual(responseData.status, 200, 'Response status');
      assertDeepEqual(JSON.parse(responseData.body), { message: 'OK' }, 'Response body');
      server.close();
    }, 10);
  }, 10);
}

// Test 16: STATUS_CODES
console.log('\n📋 Test: STATUS_CODES');
{
  assertEqual(STATUS_CODES[200], 'OK', '200 is OK');
  assertEqual(STATUS_CODES[404], 'Not Found', '404 is Not Found');
  assertEqual(STATUS_CODES[500], 'Internal Server Error', '500 is Internal Server Error');
}

// Test 17: Service Worker bridge mock
console.log('\n📋 Test: Service Worker bridge simulation');
{
  // Simulate what happens when SW sends a request
  const server = new HttpServer((req, res) => {
    res.setHeader('X-Source', 'virtual-server');
    res.end('Hello from virtual server');
  });

  server.listen(9090);

  // Simulate SW bridge request
  setTimeout(() => {
    const mockReq = new IncomingMessage();
    mockReq.method = 'POST';
    mockReq.url = '/api/data';
    mockReq.headers = { 'content-type': 'text/plain' };

    let responseData = null;
    const mockRes = new ServerResponse(mockReq, (data) => { responseData = data; });

    server.emit('request', mockReq, mockRes);

    setTimeout(() => {
      assert(responseData !== null, 'Virtual server request processed');
      assertEqual(responseData.status, 200, 'Virtual server status 200');
      assertEqual(responseData.headers['x-source'], 'virtual-server', 'Virtual server custom header');
      assertEqual(responseData.body, 'Hello from virtual server', 'Virtual server body');
      server.close();
    }, 10);
  }, 10);
}

// Test 18: Express-like route handling
console.log('\n📋 Test: Express-like route handling');
{
  const routes = {};

  function app(req, res) {
    const key = `${req.method}:${req.url}`;
    const handler = routes[key] || routes[`*:${req.url}`];
    if (handler) {
      handler(req, res);
    } else {
      res.writeHead(404);
      res.end('Not Found');
    }
  }

  app.get = (path, handler) => { routes[`GET:${path}`] = handler; };
  app.post = (path, handler) => { routes[`POST:${path}`] = handler; };

  app.get('/api/users', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify([{ id: 1, name: 'Alice' }]));
  });

  app.post('/api/users', (req, res) => {
    res.writeHead(201);
    res.end(JSON.stringify({ id: 2, name: 'Bob' }));
  });

  const server = new HttpServer(app);
  server.listen(5000);

  setTimeout(() => {
    // Test GET /api/users
    const getReq = new IncomingMessage();
    getReq.method = 'GET';
    getReq.url = '/api/users';
    getReq.headers = {};

    let getResponse = null;
    const getRes = new ServerResponse(getReq, (data) => { getResponse = data; });
    server.emit('request', getReq, getRes);

    setTimeout(() => {
      assert(getResponse !== null, 'GET /api/users handled');
      assertEqual(getResponse.status, 200, 'GET status 200');
      assertDeepEqual(JSON.parse(getResponse.body), [{ id: 1, name: 'Alice' }], 'GET response body');

      // Test POST /api/users
      const postReq = new IncomingMessage();
      postReq.method = 'POST';
      postReq.url = '/api/users';
      postReq.headers = {};

      let postResponse = null;
      const postRes = new ServerResponse(postReq, (data) => { postResponse = data; });
      server.emit('request', postReq, postRes);

      setTimeout(() => {
        assert(postResponse !== null, 'POST /api/users handled');
        assertEqual(postResponse.status, 201, 'POST status 201');

        // Test 404
        const notFoundReq = new IncomingMessage();
        notFoundReq.method = 'GET';
        notFoundReq.url = '/api/missing';
        notFoundReq.headers = {};

        let notFoundResponse = null;
        const notFoundRes = new ServerResponse(notFoundReq, (data) => { notFoundResponse = data; });
        server.emit('request', notFoundReq, notFoundRes);

        setTimeout(() => {
          assert(notFoundResponse !== null, '404 handled');
          assertEqual(notFoundResponse.status, 404, '404 status');
          assertEqual(notFoundResponse.body, 'Not Found', '404 body');
          server.close();
        }, 10);
      }, 10);
    }, 10);
  }, 10);
}

// ============================================================================
// Results
// ============================================================================

setTimeout(() => {
  console.log('\n═══════════════════════════════════════');
  console.log(`  Test Results: ${passed} passed, ${failed} failed`);
  console.log('═══════════════════════════════════════\n');

  if (errors.length > 0) {
    console.log('Failed tests:');
    errors.forEach(err => console.log(`  - ${err}`));
  }

  console.log(failed === 0 ? '✅ All tests passed!' : '❌ Some tests failed.');

  process.exit(failed > 0 ? 1 : 0);
}, 500);
