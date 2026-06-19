/**
 * Built-in modules index.
 *
 * Exports all built-in module factories and a function to create a complete builtins registry.
 */
import { createPathModule } from './path';
import { createEventsModule, EventEmitter } from './events';
import { createOsModule } from './os';
import { createUtilModule } from './util';
import { createBufferModule, BrowserBuffer } from './buffer';
import { createStreamModule, Stream, Readable, Writable, Duplex, Transform, PassThrough } from './stream';
import { createCryptoModule } from './crypto';
import { createAssertModule, AssertionError } from './assert';
import { createUrlModule, Url, URL, URLSearchParams } from './url';
import { createQuerystringModule } from './querystring';
import { createNetModule, Socket, Server as NetServer } from './net';
import { createHttpModule, IncomingMessage, ServerResponse, ClientRequest, Agent, Server as HttpServer } from './http';
import { createNpmModule } from '../npm/index';

export { createPathModule } from './path';
export { createEventsModule, EventEmitter } from './events';
export { createOsModule } from './os';
export { createUtilModule, format, inspect } from './util';
export { createBufferModule, BrowserBuffer } from './buffer';
export { createStreamModule, Stream, Readable, Writable, Duplex, Transform, PassThrough } from './stream';
export { createCryptoModule } from './crypto';
export { createAssertModule, AssertionError } from './assert';
export { createUrlModule, Url, URL, URLSearchParams } from './url';
export { createQuerystringModule } from './querystring';
export { createNetModule, Socket, NetServer } from './net';
export { createHttpModule, IncomingMessage, ServerResponse, ClientRequest, Agent, HttpServer } from './http';

/**
 * Create a complete builtins registry with all built-in modules.
 */
export function createBuiltins(): Record<string, any> {
  return {
    path: createPathModule(),
    events: createEventsModule(),
    os: createOsModule(),
    util: createUtilModule(),
    buffer: createBufferModule(),
    stream: createStreamModule(),
    crypto: createCryptoModule(),
    assert: createAssertModule(),
    url: createUrlModule(),
    querystring: createQuerystringModule(),
    net: createNetModule(),
    http: createHttpModule(),
    npm: createNpmModule(),
  };
}

/**
 * List of built-in module names.
 */
export const builtinModuleNames = [
  'path',
  'events',
  'os',
  'util',
  'buffer',
  'stream',
  'crypto',
  'assert',
  'url',
  'querystring',
  'fs',
  'http',
  'https',
  'net',
  'tls',
  'zlib',
  'child_process',
  'cluster',
  'dgram',
  'dns',
  'domain',
  'module',
  'perf_hooks',
  'process',
  'punycode',
  'readline',
  'repl',
  'string_decoder',
  'sys',
  'timers',
  'tty',
  'v8',
  'vm',
  'worker_threads',
];

/**
 * Check if a module name is a built-in module.
 */
export function isBuiltinModule(name: string): boolean {
  // Remove node: prefix if present
  const normalizedName = name.replace(/^node:/, '');
  return builtinModuleNames.includes(normalizedName);
}

/**
 * Get a built-in module by name.
 */
export function getBuiltinModule(name: string): any | undefined {
  const normalizedName = name.replace(/^node:/, '');
  const builtins = createBuiltins();
  return builtins[normalizedName];
}
