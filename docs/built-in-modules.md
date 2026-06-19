# Built-in Modules Reference

This document describes the 12 Node.js built-in module polyfills provided by wnr-core, their API compatibility, and known limitations.

## Overview

wnr-core provides browser-compatible polyfills for the following Node.js core modules:

| Module | Status | Lines | Description |
|--------|--------|-------|-------------|
| `path` | ✅ Full | ~200 | Path manipulation utilities |
| `events` | ✅ Full | ~250 | EventEmitter class |
| `buffer` | ✅ Full | ~690 | Buffer extending Uint8Array |
| `stream` | ✅ Full | ~680 | Readable, Writable, Duplex, Transform, PassThrough |
| `crypto` | ✅ Full | ~540 | Web Crypto API wrapper |
| `http` | ✅ Full | ~720 | HTTP client + server |
| `net` | ✅ Full | ~520 | Socket + Server |
| `url` | ✅ Full | ~200 | URL parsing |
| `querystring` | ✅ Full | ~150 | Query string utilities |
| `assert` | ✅ Full | ~180 | Assertion utilities |
| `util` | ✅ Full | ~300 | format, inspect, promisify |
| `os` | ⚠️ Partial | ~100 | Browser environment stubs |

## Module Details

### `path`

Full implementation of Node.js path utilities.

**Supported APIs:**

| Function | Supported | Notes |
|----------|-----------|-------|
| `path.join(...paths)` | ✅ | |
| `path.resolve(...paths)` | ✅ | |
| `path.dirname(p)` | ✅ | |
| `path.basename(p, ext?)` | ✅ | |
| `path.extname(p)` | ✅ | |
| `path.normalize(p)` | ✅ | |
| `path.isAbsolute(p)` | ✅ | |
| `path.relative(from, to)` | ✅ | |
| `path.parse(p)` | ✅ | |
| `path.format(obj)` | ✅ | |
| `path.sep` | ✅ | Always `/` |
| `path.delimiter` | ✅ | Always `:` |
| `path.posix` | ✅ | |
| `path.win32` | ⚠️ | Limited — always uses `/` |

**Usage:**

```typescript
const path = require('path');

path.join('/home', 'user', 'docs'); // '/home/user/docs'
path.resolve('src', 'index.ts'); // '/src/index.ts' (relative to cwd)
path.extname('file.tar.gz'); // '.gz'
path.parse('/home/user/file.txt');
// { root: '/', dir: '/home/user', base: 'file.txt', ext: '.txt', name: 'file' }
```

---

### `events`

Full EventEmitter implementation.

**Supported APIs:**

| Function | Supported | Notes |
|----------|-----------|-------|
| `new EventEmitter()` | ✅ | |
| `emitter.on(event, listener)` | ✅ | |
| `emitter.once(event, listener)` | ✅ | |
| `emitter.emit(event, ...args)` | ✅ | |
| `emitter.removeListener(event, listener)` | ✅ | |
| `emitter.removeAllListeners(event?)` | ✅ | |
| `emitter.removeListener()` | ✅ | Alias for `off()` |
| `emitter.listeners(event)` | ✅ | |
| `emitter.listenerCount(event)` | ✅ | |
| `emitter.prependListener(event, listener)` | ✅ | |
| `emitter.prependOnceListener(event, listener)` | ✅ | |
| `emitter.eventNames()` | ✅ | |
| `emitter.setMaxListeners(n)` | ✅ | |
| `emitter.getMaxListeners()` | ✅ | |
| `EventEmitter.once(emitter, event)` | ✅ | Static method |
| `EventEmitter.on(emitter, event)` | ✅ | Static async iterator |

**Usage:**

```typescript
const { EventEmitter } = require('events');

const emitter = new EventEmitter();

emitter.on('data', (chunk) => {
  console.log('Received:', chunk);
});

emitter.once('end', () => {
  console.log('Stream ended');
});

emitter.emit('data', 'Hello'); // "Received: Hello"
emitter.emit('data', 'World'); // "Received: World"
emitter.emit('end');           // "Stream ended"
```

---

### `buffer`

Full Buffer implementation extending Uint8Array.

**Supported APIs:**

| Function | Supported | Notes |
|----------|-----------|-------|
| `Buffer.from(data, encoding?)` | ✅ | string, ArrayBuffer, Uint8Array |
| `Buffer.alloc(size, fill?)` | ✅ | |
| `Buffer.allocUnsafe(size)` | ✅ | |
| `Buffer.isBuffer(obj)` | ✅ | |
| `Buffer.byteLength(str, encoding?)` | ✅ | |
| `Buffer.concat(list)` | ✅ | |
| `buf.toString(encoding?, start?, end?)` | ✅ | |
| `buf.write(string, offset?, length?, encoding?)` | ✅ | |
| `buf.slice(start?, end?)` | ✅ | |
| `buf.equals(other)` | ✅ | |
| `buf.compare(other)` | ✅ | |
| `buf.indexOf(value, byteOffset?)` | ✅ | |
| `buf.readUInt8(offset)` | ✅ | |
| `buf.writeUInt8(value, offset)` | ✅ | |
| `buf.readUInt16BE/LE(offset)` | ✅ | |
| `buf.writeUInt16BE/LE(value, offset)` | ✅ | |
| `buf.readUInt32BE/LE(offset)` | ✅ | |
| `buf.writeUInt32BE/LE(value, offset)` | ✅ | |
| `buf.readInt8/16/32(offset)` | ✅ | |
| `buf.writeInt8/16/32(value, offset)` | ✅ | |
| `buf.readFloat/DoubleBE/LE(offset)` | ✅ | |
| `buf.writeFloat/DoubleBE/LE(value, offset)` | ✅ | |
| `buf.fill(value, offset?, end?)` | ✅ | |
| `buf.copy(target, targetStart?, sourceStart?, sourceEnd?)` | ✅ | |

**Supported encodings:** `utf8`, `ascii`, `binary`, `base64`, `hex`, `latin1`

**Usage:**

```typescript
const { Buffer } = require('buffer');

const buf = Buffer.from('Hello, World!', 'utf8');
console.log(buf.toString()); // "Hello, World!"
console.log(buf.length); // 13

const buf2 = Buffer.alloc(4);
buf2.writeUInt32BE(0xDEADBEEF, 0);
console.log(buf2.readUInt32BE(0)); // 3735928559

const combined = Buffer.concat([buf, buf2]);
console.log(combined.length); // 17
```

---

### `stream`

Full stream implementations with pipe/pipeline support.

**Supported APIs:**

| Class/Function | Supported | Notes |
|----------------|-----------|-------|
| `Readable` | ✅ | |
| `Writable` | ✅ | |
| `Duplex` | ✅ | |
| `Transform` | ✅ | |
| `PassThrough` | ✅ | |
| `stream.Readable.from(iterable)` | ✅ | |
| `stream.pipeline(...streams)` | ✅ | |
| `stream.finished(stream, callback)` | ✅ | |
| `readable.pipe(destination)` | ✅ | |
| `readable.unpipe(destination)` | ✅ | |
| `readable.pause()` | ✅ | |
| `readable.resume()` | ✅ | |
| `readable.destroy(error?)` | ✅ | |
| `writable.write(chunk, encoding?, callback?)` | ✅ | |
| `writable.end(chunk?, encoding?, callback?)` | ✅ | |

**Usage:**

```typescript
const { Readable, Writable, Transform, pipeline } = require('stream');

// Create a readable stream
const readable = new Readable({
  read() {
    this.push('Hello, ');
    this.push('World!');
    this.push(null);
  }
});

// Create a transform stream
const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    this.push(chunk.toString().toUpperCase());
    callback();
  }
});

// Create a writable stream
const writable = new Writable({
  write(chunk, encoding, callback) {
    console.log(chunk.toString());
    callback();
  }
});

// Pipe them together
pipeline(readable, uppercase, writable, (err) => {
  if (err) console.error('Pipeline failed:', err);
  else console.log('Pipeline complete');
});
// Output: "HELLO, WORLD!"
```

---

### `crypto`

Web Crypto API wrapper providing Node.js-compatible crypto functions.

**Supported APIs:**

| Function | Supported | Notes |
|----------|-----------|-------|
| `crypto.randomBytes(size)` | ✅ | Uses `crypto.getRandomValues` |
| `crypto.createHash(algorithm)` | ✅ | SHA-256, SHA-384, SHA-512 |
| `crypto.createHmac(algorithm, key)` | ✅ | |
| `hash.update(data)` | ✅ | |
| `hash.digest(encoding?)` | ✅ | hex, base64, binary |
| `crypto.pbkdf2(password, salt, iterations, keylen, digest)` | ✅ | |
| `crypto.scrypt(password, salt, keylen, options?)` | ✅ | |
| `crypto.generateKeyPair(type, options, callback)` | ✅ | RSA, EC |
| `crypto.sign(algorithm, data, key)` | ✅ | |
| `crypto.verify(algorithm, data, key, signature)` | ✅ | |
| `crypto.createCipheriv(algorithm, key, iv)` | ✅ | AES-CBC, AES-GCM |
| `crypto.createDecipheriv(algorithm, key, iv)` | ✅ | |
| `crypto.createDiffieHellman(primeLength)` | ⚠️ | Limited |

**Supported hash algorithms:** `sha256`, `sha384`, `sha512`

**Usage:**

```typescript
const crypto = require('crypto');

// Random bytes
const random = crypto.randomBytes(32);
console.log(random.toString('hex'));

// Hash
const hash = crypto.createHash('sha256');
hash.update('Hello, World!');
console.log(hash.digest('hex'));

// HMAC
const hmac = crypto.createHmac('sha256', 'secret-key');
hmac.update('message');
console.log(hmac.digest('base64'));

// pbkdf2
crypto.pbkdf2('password', 'salt', 100000, 64, 'sha512', (err, key) => {
  console.log(key.toString('hex'));
});
```

**Limitations:**

- Relies on the browser's Web Crypto API — algorithms available depend on the browser
- `createDiffieHellman` has limited support
- Some legacy ciphers (DES, RC4) are not available
- Certificate-related APIs (`tls`, `x509`) are not supported

---

### `http`

HTTP client (fetch-based) and server (Service Worker bridge).

**Supported APIs:**

| Class/Function | Supported | Notes |
|----------------|-----------|-------|
| `http.createServer(requestListener)` | ✅ | Via Service Worker bridge |
| `http.request(options, callback)` | ✅ | Uses `fetch()` |
| `http.get(url, callback)` | ✅ | |
| `http.Server` | ✅ | |
| `http.IncomingMessage` | ✅ | |
| `http.ServerResponse` | ✅ | |
| `http.ClientRequest` | ✅ | |
| `http.Agent` | ✅ | |
| `http.STATUS_CODES` | ✅ | Full status code map |
| `server.listen(port, callback?)` | ✅ | Registers with bridge |
| `server.close(callback?)` | ✅ | |
| `res.writeHead(statusCode, headers?)` | ✅ | |
| `res.setHeader(name, value)` | ✅ | |
| `res.end(data?)` | ✅ | |
| `res.write(chunk)` | ✅ | |

**Server usage:**

```typescript
const http = require('http');

const server = http.createServer((req, res) => {
  console.log(`${req.method} ${req.url}`);

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Hello from the browser!' }));
});

server.listen(3000, () => {
  console.log('Server running on port 3000');
});
```

**Client usage:**

```typescript
const http = require('http');

http.get('https://api.example.com/data', (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => { console.log(JSON.parse(data)); });
});
```

**Limitations:**

- Server requires Service Worker registration
- Client uses `fetch()` internally — subject to CORS restrictions
- HTTPS client requests use the browser's native TLS — no custom CA/cert support

---

### `net`

TCP-like socket and server using WebSocket and virtual pipes.

**Supported APIs:**

| Class/Function | Supported | Notes |
|----------------|-----------|-------|
| `net.Socket` | ✅ | Duplex stream |
| `net.Server` | ✅ | |
| `net.createConnection(options)` | ✅ | |
| `socket.connect(port, host, callback?)` | ✅ | |
| `socket.write(data, encoding?, callback?)` | ✅ | |
| `socket.end(data?, encoding?)` | ✅ | |
| `socket.destroy(error?)` | ✅ | |
| `server.listen(port, host?, callback?)` | ✅ | Virtual pipe for localhost |
| `server.close(callback?)` | ✅ | |

**Usage:**

```typescript
const net = require('net');

// Create a TCP server (virtual pipe)
const server = net.createServer((socket) => {
  socket.on('data', (data) => {
    console.log('Received:', data.toString());
    socket.write('Echo: ' + data);
  });
});

server.listen(8080, () => {
  console.log('Server listening on port 8080');
});
```

**Limitations:**

- External connections use WebSocket (not raw TCP)
- Localhost connections use virtual pipes (in-memory)
- No TLS/SSL support (use `https` module or browser fetch)

---

### `url`

URL parsing and formatting using the browser's URL API.

**Supported APIs:**

| Function | Supported | Notes |
|----------|-----------|-------|
| `url.parse(urlString)` | ✅ | Legacy API |
| `url.format(urlObject)` | ✅ | Legacy API |
| `url.resolve(from, to)` | ✅ | Legacy API |
| `new URL(input, base?)` | ✅ | WHATWG URL API |
| `new URLSearchParams(init?)` | ✅ | |

**Usage:**

```typescript
const url = require('url');

// Legacy API
const parsed = url.parse('https://example.com/path?foo=bar#hash');
console.log(parsed.pathname); // '/path'
console.log(parsed.query); // 'foo=bar'

// WHATWG API
const myUrl = new URL('https://example.com/path?foo=bar');
console.log(myUrl.searchParams.get('foo')); // 'bar'
```

---

### `querystring`

Query string parsing and formatting.

**Supported APIs:**

| Function | Supported | Notes |
|----------|-----------|-------|
| `querystring.parse(str, sep?, eq?, options?)` | ✅ | |
| `querystring.stringify(obj, sep?, eq?, options?)` | ✅ | |
| `querystring.escape(str)` | ✅ | |
| `querystring.unescape(str)` | ✅ | |

**Usage:**

```typescript
const querystring = require('querystring');

const parsed = querystring.parse('foo=bar&baz=qux');
console.log(parsed); // { foo: 'bar', baz: 'qux' }

const str = querystring.stringify({ foo: 'bar', baz: 'qux' });
console.log(str); // 'foo=bar&baz=qux'
```

---

### `assert`

Assertion utilities.

**Supported APIs:**

| Function | Supported | Notes |
|----------|-----------|-------|
| `assert(value, message?)` | ✅ | |
| `assert.equal(actual, expected, message?)` | ✅ | |
| `assert.notEqual(actual, expected, message?)` | ✅ | |
| `assert.deepEqual(actual, expected, message?)` | ✅ | |
| `assert.notDeepEqual(actual, expected, message?)` | ✅ | |
| `assert.strictEqual(actual, expected, message?)` | ✅ | |
| `assert.notStrictEqual(actual, expected, message?)` | ✅ | |
| `assert.throws(fn, error?, message?)` | ✅ | |
| `assert.doesNotThrow(fn, error?, message?)` | ✅ | |
| `assert.rejects(asyncFn, error?, message?)` | ✅ | |
| `assert.ok(value, message?)` | ✅ | |
| `AssertionError` | ✅ | |

**Usage:**

```typescript
const assert = require('assert');

assert.ok(true);
assert.equal(1, 1);
assert.deepStrictEqual({ a: 1 }, { a: 1 });
assert.throws(() => { throw new Error('fail'); });
```

---

### `util`

Utility functions.

**Supported APIs:**

| Function | Supported | Notes |
|----------|-----------|-------|
| `util.format(f, ...args)` | ✅ | |
| `util.inspect(object, options?)` | ✅ | |
| `util.promisify(fn)` | ✅ | |
| `util.callbackify(fn)` | ✅ | |
| `util.types` | ⚠️ | Partial |
| `util.log(string)` | ✅ | Deprecated |

**Usage:**

```typescript
const util = require('util');

console.log(util.format('Hello %s, you have %d items', 'Alice', 5));
// "Hello Alice, you have 5 items"

console.log(util.inspect({ a: { b: { c: 1 } } }, { depth: 2 }));
// "{ a: { b: [Object] } }"

const fs = require('fs');
const readFile = util.promisify(fs.readFile);
```

---

### `os`

Browser environment stubs.

**Supported APIs:**

| Function | Supported | Notes |
|----------|-----------|-------|
| `os.hostname()` | ✅ | Returns browser hostname |
| `os.platform()` | ✅ | Returns browser platform |
| `os.arch()` | ✅ | Returns `'browser'` |
| `os.type()` | ✅ | Returns browser OS type |
| `os.release()` | ✅ | Returns browser version |
| `os.uptime()` | ✅ | Time since page load |
| `os.totalmem()` | ⚠️ | Returns 0 (not available) |
| `os.freemem()` | ⚠️ | Returns 0 (not available) |
| `os.cpus()` | ⚠️ | Returns empty array |
| `os.userInfo()` | ✅ | Returns browser user info |
| `os.EOL` | ✅ | Always `\n` |
| `os.tmpdir()` | ✅ | Returns `/tmp` |
| `os.homedir()` | ✅ | Returns `/home/user` |

**Limitations:**

- Memory information is not available in browsers
- CPU information is not available in browsers
- Values are approximations of the browser environment, not the real OS

---

## Adding New Built-in Modules

To add a new built-in module polyfill:

1. Create `wasi-polyfill/builtins/my-module.ts`:

```typescript
/**
 * MyModule polyfill for browser environment.
 */

export function createMyModule(): any {
  return {
    // Module API
    myFunction(arg: string): string {
      return arg.toUpperCase();
    },
  };
}
```

2. Register it in `wasi-polyfill/builtins/index.ts`:

```typescript
import { createMyModule } from './my-module';

export function createBuiltins(): Record<string, any> {
  return {
    // ... existing modules
    mymodule: createMyModule(),
  };
}
```

3. Add it to `builtinModuleNames`:

```typescript
export const builtinModuleNames = [
  // ... existing names
  'mymodule',
];
```

4. Add tests and update this document.
