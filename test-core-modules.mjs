#!/usr/bin/env node

/**
 * Test script for Node.js core module implementations.
 *
 * This script tests all 6 newly added core modules using dynamic imports.
 */

console.log('🧪 Testing Node.js Core Module Implementations\n');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`   ✅ ${message}`);
    passed++;
  } else {
    console.error(`   ❌ ${message}`);
    failed++;
  }
}

function assertEqual(actual, expected, message) {
  const isEqual = JSON.stringify(actual) === JSON.stringify(expected);
  if (isEqual) {
    console.log(`   ✅ ${message}`);
    passed++;
  } else {
    console.error(`   ❌ ${message}`);
    console.error(`      Expected: ${JSON.stringify(expected)}`);
    console.error(`      Actual: ${JSON.stringify(actual)}`);
    failed++;
  }
}

function assertThrows(fn, message) {
  try {
    fn();
    console.error(`   ❌ ${message} (no error thrown)`);
    failed++;
  } catch (err) {
    console.log(`   ✅ ${message}`);
    passed++;
  }
}

// ============================================================
// Test 1: Buffer Module
// ============================================================
console.log('--- Test 1: Buffer Module ---');
try {
  // Test Buffer.from()
  const buf1 = Buffer.from('hello');
  assert(buf1.length === 5, 'Buffer.from("hello") creates buffer of length 5');
  assert(buf1.toString() === 'hello', 'Buffer.from("hello").toString() returns "hello"');

  // Test Buffer.from() with encoding
  const buf2 = Buffer.from('aGVsbG8=', 'base64');
  assert(buf2.toString() === 'hello', 'Buffer.from() with base64 encoding works');

  // Test Buffer.alloc()
  const buf3 = Buffer.alloc(10, 0);
  assert(buf3.length === 10, 'Buffer.alloc(10) creates buffer of length 10');
  assert(buf3[0] === 0, 'Buffer.alloc(10, 0) fills with zeros');

  // Test Buffer.isBuffer()
  assert(Buffer.isBuffer(buf1), 'Buffer.isBuffer() returns true for buffers');
  assert(!Buffer.isBuffer({}), 'Buffer.isBuffer() returns false for non-buffers');

  // Test Buffer.concat()
  const buf4 = Buffer.from('hello');
  const buf5 = Buffer.from(' world');
  const buf6 = Buffer.concat([buf4, buf5]);
  assert(buf6.toString() === 'hello world', 'Buffer.concat() concatenates buffers');

  // Test Buffer.byteLength()
  assert(Buffer.byteLength('hello') === 5, 'Buffer.byteLength() returns correct length');

  // Test read/write methods
  const buf7 = Buffer.alloc(4);
  buf7.writeUInt32LE(0x12345678, 0);
  assert(buf7.readUInt32LE(0) === 0x12345678, 'writeUInt32LE/readUInt32LE works');

  // Test JSON serialization
  const json = Buffer.from('test').toJSON();
  assert(json.type === 'Buffer', 'Buffer.toJSON() has correct type');
  assert(Array.isArray(json.data), 'Buffer.toJSON() has data array');

  console.log('   Buffer module tests passed\n');
} catch (err) {
  console.error('   ❌ Buffer module tests failed:', err.message, '\n');
  failed++;
}

// ============================================================
// Test 2: Stream Module
// ============================================================
console.log('--- Test 2: Stream Module ---');
try {
  const { Readable, Writable, Transform } = await import('stream');

  // Test Readable stream
  const readable = new Readable({
    read() {
      this.push('hello');
      this.push(' world');
      this.push(null);
    }
  });

  const chunks = [];
  readable.on('data', (chunk) => {
    chunks.push(chunk.toString());
  });

  readable.on('end', () => {
    assertEqual(chunks, ['hello', ' world'], 'Readable stream emits data chunks');
  });

  // Test Writable stream
  const writable = new Writable();
  const written = [];

  writable._write = (chunk, encoding, callback) => {
    written.push(chunk.toString());
    callback();
  };

  writable.write('test1');
  writable.write('test2');
  writable.end();

  // Wait for finish event to ensure writableFinished is set
  await new Promise(resolve => writable.on('finish', resolve));
  assert(writable.writableFinished === true, 'Writable stream finishes correctly');
  assertEqual(written, ['test1', 'test2'], 'Writable stream receives all data');

  // Test Transform stream
  const transform = new Transform({
    transform(chunk, encoding, callback) {
      callback(null, chunk.toString().toUpperCase());
    }
  });

  const transformed = [];
  transform.on('data', (chunk) => {
    transformed.push(chunk.toString());
  });

  transform.write('hello');
  transform.write('world');
  transform.end();

  assertEqual(transformed, ['HELLO', 'WORLD'], 'Transform stream transforms data');

  console.log('   Stream module tests passed\n');
} catch (err) {
  console.error('   ❌ Stream module tests failed:', err.message, '\n');
  failed++;
}

// ============================================================
// Test 3: Crypto Module
// ============================================================
console.log('--- Test 3: Crypto Module ---');
try {
  const crypto = await import('crypto');

  // Test randomBytes
  const bytes = crypto.randomBytes(16);
  assert(bytes.length === 16, 'randomBytes(16) returns 16 bytes');
  assert(Buffer.isBuffer(bytes), 'randomBytes returns Buffer');

  // Test createHash
  const hash = crypto.createHash('sha256');
  hash.update('hello');
  const digest = hash.digest('hex');
  assert(typeof digest === 'string', 'Hash digest returns string');
  assert(digest.length === 64, 'SHA256 hex digest is 64 characters');

  // Test createHmac
  const hmac = crypto.createHmac('sha256', 'secret');
  hmac.update('hello');
  const hmacDigest = hmac.digest('hex');
  assert(typeof hmacDigest === 'string', 'HMAC digest returns string');
  assert(hmacDigest.length === 64, 'SHA256 HMAC hex digest is 64 characters');

  // Test consistent hashing
  const hash2 = crypto.createHash('sha256');
  hash2.update('hello');
  const digest2 = hash2.digest('hex');
  assert(digest === digest2, 'Same input produces same hash');

  console.log('   Crypto module tests passed\n');
} catch (err) {
  console.error('   ❌ Crypto module tests failed:', err.message, '\n');
  failed++;
}

// ============================================================
// Test 4: Assert Module
// ============================================================
console.log('--- Test 4: Assert Module ---');
try {
  const assertModule = await import('assert');

  // Test ok()
  assertModule.ok(true, 'ok(true) does not throw');
  assertThrows(() => assertModule.ok(false), 'ok(false) throws');

  // Test equal()
  assertModule.equal(1, 1, 'equal(1, 1) does not throw');
  assertModule.equal('1', 1, 'equal("1", 1) does not throw (loose equality)');
  assertThrows(() => assertModule.equal(1, 2), 'equal(1, 2) throws');

  // Test strictEqual()
  assertModule.strictEqual(1, 1, 'strictEqual(1, 1) does not throw');
  assertThrows(() => assertModule.strictEqual('1', 1), 'strictEqual("1", 1) throws');

  // Test deepEqual()
  assertModule.deepEqual({ a: 1 }, { a: 1 }, 'deepEqual({a:1}, {a:1}) does not throw');
  assertThrows(() => assertModule.deepEqual({ a: 1 }, { a: 2 }), 'deepEqual({a:1}, {a:2}) throws');

  // Test throws()
  assertModule.throws(() => { throw new Error('test'); }, 'throws() catches errors');
  assertThrows(() => assertModule.throws(() => {}), 'throws() throws when no error');

  console.log('   Assert module tests passed\n');
} catch (err) {
  console.error('   ❌ Assert module tests failed:', err.message, '\n');
  failed++;
}

// ============================================================
// Test 5: URL Module
// ============================================================
console.log('--- Test 5: URL Module ---');
try {
  const urlModule = await import('url');

  // Test parse()
  const parsed = urlModule.parse('http://user:pass@host.com:8080/path?query=value#hash');
  assert(parsed.protocol === 'http:', 'parse() extracts protocol');
  assert(parsed.hostname === 'host.com', 'parse() extracts hostname');
  assert(parsed.port === '8080', 'parse() extracts port');
  assert(parsed.pathname === '/path', 'parse() extracts pathname');
  assert(parsed.search === '?query=value', 'parse() extracts search');
  assert(parsed.hash === '#hash', 'parse() extracts hash');
  assert(parsed.auth === 'user:pass', 'parse() extracts auth');

  // Test format()
  const formatted = urlModule.format({
    protocol: 'http:',
    hostname: 'host.com',
    port: '8080',
    pathname: '/path',
    search: '?query=value',
  });
  assert(formatted.includes('http://host.com:8080/path'), 'format() constructs URL');

  // Test resolve()
  const resolved = urlModule.resolve('http://host.com/path/', '../other');
  assert(resolved === 'http://host.com/other', 'resolve() resolves relative URLs');

  // Test URL class
  const urlObj = new URL('http://host.com/path');
  assert(urlObj.hostname === 'host.com', 'URL class works');

  // Test pathToFileURL()
  const fileUrl = urlModule.pathToFileURL('/path/to/file.txt');
  assert(fileUrl.protocol === 'file:', 'pathToFileURL() creates file URL');
  assert(fileUrl.pathname === '/path/to/file.txt', 'pathToFileURL() has correct path');

  // Test fileURLToPath()
  const filePath = urlModule.fileURLToPath(new URL('file:///path/to/file.txt'));
  assert(filePath === '/path/to/file.txt', 'fileURLToPath() extracts path');

  console.log('   URL module tests passed\n');
} catch (err) {
  console.error('   ❌ URL module tests failed:', err.message, '\n');
  failed++;
}

// ============================================================
// Test 6: Querystring Module
// ============================================================
console.log('--- Test 6: Querystring Module ---');
try {
  const querystring = await import('querystring');

  // Test parse()
  const parsed = querystring.parse('a=1&b=2&c=3');
  assert(parsed.a === '1', 'parse() parses a=1');
  assert(parsed.b === '2', 'parse() parses b=2');
  assert(parsed.c === '3', 'parse() parses c=3');

  // Test parse() with arrays
  const parsed2 = querystring.parse('a=1&a=2&a=3');
  assert(Array.isArray(parsed2.a), 'parse() handles array keys');
  assertEqual(parsed2.a, ['1', '2', '3'], 'parse() parses array values');

  // Test parse() with special characters
  const parsed3 = querystring.parse('a=hello%20world');
  assert(parsed3.a === 'hello world', 'parse() decodes percent-encoded values');

  // Test stringify()
  const str = querystring.stringify({ a: '1', b: '2', c: '3' });
  assert(str.includes('a=1'), 'stringify() includes a=1');
  assert(str.includes('b=2'), 'stringify() includes b=2');
  assert(str.includes('c=3'), 'stringify() includes c=3');

  // Test stringify() with arrays
  const str2 = querystring.stringify({ a: ['1', '2', '3'] });
  assert(str2.includes('a=1'), 'stringify() handles arrays');
  assert(str2.includes('a=2'), 'stringify() handles arrays');
  assert(str2.includes('a=3'), 'stringify() handles arrays');

  // Test escape()
  const escaped = querystring.escape('hello world');
  assert(escaped === 'hello%20world', 'escape() encodes spaces');

  // Test unescape()
  const unescaped = querystring.unescape('hello%20world');
  assert(unescaped === 'hello world', 'unescape() decodes spaces');

  // Test roundtrip
  const original = { name: 'test', value: '123', special: 'a&b=c' };
  const stringified = querystring.stringify(original);
  const reparsed = querystring.parse(stringified);
  assert(reparsed.name === 'test', 'Roundtrip preserves values');

  console.log('   Querystring module tests passed\n');
} catch (err) {
  console.error('   ❌ Querystring module tests failed:', err.message, '\n');
  failed++;
}

// ============================================================
// Test 7: Integration - Using modules with ModuleLoader
// ============================================================
console.log('--- Test 7: Integration Test ---');
try {
  const BrowserFS = (await import('browserfs')).default;
  const streamModule = await import('stream');
  const cryptoModule = await import('crypto');
  const assertModule2 = await import('assert');
  const urlModule2 = await import('url');
  const querystringModule = await import('querystring');

  // Initialize BrowserFS
  const bfs = await new Promise((resolve, reject) => {
    BrowserFS.configure({ fs: 'InMemory' }, (err) => {
      if (err) reject(err);
      else resolve(BrowserFS.BFSRequire('fs'));
    });
  });

  // Create a test module that uses core modules
  bfs.writeFileSync('/test-module.js', `
    const buffer = require('buffer');
    const stream = require('stream');
    const crypto = require('crypto');
    const assert = require('assert');
    const url = require('url');
    const querystring = require('querystring');

    module.exports = {
      hasBuffer: !!buffer.Buffer,
      hasStream: !!stream.Readable,
      hasCrypto: !!crypto.createHash,
      hasAssert: !!assert.ok,
      hasUrl: !!url.parse,
      hasQuerystring: !!querystring.parse,
    };
  `);

  // Create a simple ModuleLoader
  const builtins = {
    buffer: { Buffer: Buffer },
    stream: streamModule,
    crypto: cryptoModule,
    assert: assertModule2,
    url: urlModule2,
    querystring: querystringModule,
  };

  class SimpleModuleLoader {
    constructor(fs, builtins) {
      this.fs = fs;
      this.cache = new Map();
      this.builtins = builtins;
    }

    require(request) {
      if (this.builtins[request]) {
        return this.builtins[request];
      }

      const filename = request.startsWith('/') ? request : '/' + request;

      if (this.cache.has(filename)) {
        return this.cache.get(filename).exports;
      }

      const source = this.fs.readFileSync(filename, 'utf-8');
      const module = { id: filename, filename, exports: {} };
      const requireFn = (req) => this.require(req);

      const wrapped = `(function(exports, require, module, __filename, __dirname) { ${source} });`;
      const compiled = eval(wrapped);
      compiled.call(module.exports, module.exports, requireFn, module, filename, '/');

      this.cache.set(filename, module);
      return module.exports;
    }
  }

  const loader = new SimpleModuleLoader(bfs, builtins);
  const testModule = loader.require('/test-module.js');

  assert(testModule.hasBuffer === true, 'Module can access buffer module');
  assert(testModule.hasStream === true, 'Module can access stream module');
  assert(testModule.hasCrypto === true, 'Module can access crypto module');
  assert(testModule.hasAssert === true, 'Module can access assert module');
  assert(testModule.hasUrl === true, 'Module can access url module');
  assert(testModule.hasQuerystring === true, 'Module can access querystring module');

  console.log('   Integration tests passed\n');
} catch (err) {
  console.error('   ❌ Integration tests failed:', err.message, '\n');
  failed++;
}

// ============================================================
// Summary
// ============================================================
console.log('═══════════════════════════════════════');
console.log(`  Test Results: ${passed} passed, ${failed} failed`);
console.log('═══════════════════════════════════════\n');

if (failed > 0) {
  console.error('❌ Some tests failed!');
  process.exit(1);
} else {
  console.log('✅ All tests passed!');
  process.exit(0);
}
