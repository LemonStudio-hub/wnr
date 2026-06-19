/**
 * Built-in buffer module implementation.
 *
 * Provides Buffer functionality using the browser's native Uint8Array
 * and the buffer npm package polyfill.
 */

// Check if Buffer is available globally (Node.js or polyfill)
const _Buffer = typeof Buffer !== 'undefined' ? Buffer : null;

/**
 * Buffer class that extends Uint8Array with Node.js Buffer API.
 */
export class BrowserBuffer extends Uint8Array {
  /**
   * Create a Buffer from various input types.
   */
  static from(value: any, encodingOrOffset?: string | number, length?: number): BrowserBuffer {
    if (typeof value === 'string') {
      const encoding = typeof encodingOrOffset === 'string' ? encodingOrOffset : 'utf8';
      return BrowserBuffer.fromString(value, encoding);
    }

    if (value instanceof ArrayBuffer) {
      const offset = typeof encodingOrOffset === 'number' ? encodingOrOffset : 0;
      return new BrowserBuffer(value, offset, length);
    }

    if (ArrayBuffer.isView(value)) {
      return new BrowserBuffer(value.buffer, value.byteOffset, value.byteLength);
    }

    if (Array.isArray(value)) {
      return new BrowserBuffer(value);
    }

    if (value && typeof value.length === 'number') {
      return new BrowserBuffer(Array.from(value));
    }

    throw new TypeError('First argument must be a string, Buffer, ArrayBuffer, Array, or array-like object');
  }

  /**
   * Create a Buffer from a string with given encoding.
   */
  static fromString(str: string, encoding: string = 'utf8'): BrowserBuffer {
    switch (encoding.toLowerCase()) {
      case 'utf8':
      case 'utf-8':
        return BrowserBuffer.fromUtf8(str);
      case 'ascii':
        return BrowserBuffer.fromAscii(str);
      case 'binary':
        return BrowserBuffer.fromBinary(str);
      case 'hex':
        return BrowserBuffer.fromHex(str);
      case 'base64':
      case 'base64url':
        return BrowserBuffer.fromBase64(str);
      case 'latin1':
      case 'binary':
        return BrowserBuffer.fromLatin1(str);
      default:
        throw new Error(`Unknown encoding: ${encoding}`);
    }
  }

  /**
   * Create a Buffer from UTF-8 string.
   */
  private static fromUtf8(str: string): BrowserBuffer {
    const encoder = new TextEncoder();
    const encoded = encoder.encode(str);
    return new BrowserBuffer(encoded);
  }

  /**
   * Create a Buffer from ASCII string.
   */
  private static fromAscii(str: string): BrowserBuffer {
    const buf = new BrowserBuffer(str.length);
    for (let i = 0; i < str.length; i++) {
      buf[i] = str.charCodeAt(i) & 0x7f;
    }
    return buf;
  }

  /**
   * Create a Buffer from binary string.
   */
  private static fromBinary(str: string): BrowserBuffer {
    const buf = new BrowserBuffer(str.length);
    for (let i = 0; i < str.length; i++) {
      buf[i] = str.charCodeAt(i) & 0xff;
    }
    return buf;
  }

  /**
   * Create a Buffer from hex string.
   */
  private static fromHex(str: string): BrowserBuffer {
    const cleanHex = str.replace(/[^0-9a-fA-F]/g, '');
    if (cleanHex.length % 2 !== 0) {
      throw new Error('Invalid hex string');
    }
    const buf = new BrowserBuffer(cleanHex.length / 2);
    for (let i = 0; i < cleanHex.length; i += 2) {
      buf[i / 2] = parseInt(cleanHex.slice(i, i + 2), 16);
    }
    return buf;
  }

  /**
   * Create a Buffer from base64 string.
   */
  private static fromBase64(str: string): BrowserBuffer {
    // Handle base64url encoding
    const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64);
    return BrowserBuffer.fromBinary(binary);
  }

  /**
   * Create a Buffer from Latin-1 string.
   */
  private static fromLatin1(str: string): BrowserBuffer {
    const buf = new BrowserBuffer(str.length);
    for (let i = 0; i < str.length; i++) {
      buf[i] = str.charCodeAt(i) & 0xff;
    }
    return buf;
  }

  /**
   * Allocate a new Buffer of specified size.
   */
  static alloc(size: number, fill?: string | number | Uint8Array, encoding?: string): BrowserBuffer {
    const buf = new BrowserBuffer(size);
    if (fill !== undefined) {
      buf.fill(fill, 0, size, encoding);
    }
    return buf;
  }

  /**
   * Allocate a new uninitialized Buffer of specified size.
   */
  static allocUnsafe(size: number): BrowserBuffer {
    return new BrowserBuffer(size);
  }

  /**
   * Allocate a new uninitialized Buffer of specified size (slower, but safer).
   */
  static allocUnsafeSlow(size: number): BrowserBuffer {
    return new BrowserBuffer(size);
  }

  /**
   * Create a Buffer from an array of bytes.
   */
  static of(...items: number[]): BrowserBuffer {
    return new BrowserBuffer(items);
  }

  /**
   * Check if a value is a Buffer.
   */
  static isBuffer(obj: any): obj is BrowserBuffer {
    return obj instanceof BrowserBuffer;
  }

  /**
   * Check if encoding is valid.
   */
  static isEncoding(encoding: string): boolean {
    const validEncodings = ['utf8', 'utf-8', 'ascii', 'binary', 'hex', 'base64', 'base64url', 'latin1'];
    return validEncodings.includes(encoding.toLowerCase());
  }

  /**
   * Get the byte length of a string.
   */
  static byteLength(string: string | ArrayBuffer | ArrayBufferView, encoding?: string): number {
    if (typeof string === 'string') {
      const buf = BrowserBuffer.from(string, encoding);
      return buf.length;
    }
    if (string instanceof ArrayBuffer) {
      return string.byteLength;
    }
    if (ArrayBuffer.isView(string)) {
      return string.byteLength;
    }
    throw new TypeError('First argument must be a string, Buffer, or ArrayBuffer');
  }

  /**
   * Compare two Buffers.
   */
  static compare(buf1: Uint8Array, buf2: Uint8Array): number {
    const len = Math.min(buf1.length, buf2.length);
    for (let i = 0; i < len; i++) {
      if (buf1[i] !== buf2[i]) {
        return buf1[i] - buf2[i];
      }
    }
    return buf1.length - buf2.length;
  }

  /**
   * Concatenate an array of Buffers.
   */
  static concat(list: Uint8Array[], totalLength?: number): BrowserBuffer {
    if (totalLength === undefined) {
      totalLength = list.reduce((acc, buf) => acc + buf.length, 0);
    }

    const result = new BrowserBuffer(totalLength);
    let offset = 0;
    for (const buf of list) {
      result.set(buf, offset);
      offset += buf.length;
    }
    return result;
  }

  /**
   * Get the encoding of a Buffer (always returns 'utf8').
   */
  static get encoding(): string {
    return 'utf8';
  }

  /**
   * Write a string to the Buffer.
   */
  write(string: string, offset: number = 0, length: number = this.length - offset, encoding: string = 'utf8'): number {
    const buf = BrowserBuffer.from(string, encoding);
    const bytesToWrite = Math.min(buf.length, length);
    this.set(buf.subarray(0, bytesToWrite), offset);
    return bytesToWrite;
  }

  /**
   * Convert Buffer to string.
   */
  toString(encoding: string = 'utf8', start: number = 0, end: number = this.length): string {
    const slice = this.subarray(start, end);
    return BrowserBuffer.bufferToString(slice, encoding);
  }

  /**
   * Convert Buffer to JSON.
   */
  toJSON(): { type: 'Buffer'; data: number[] } {
    return {
      type: 'Buffer',
      data: Array.from(this),
    };
  }

  /**
   * Convert Buffer to string (alias for toString).
   */
  toLocaleString(encoding?: string, start?: number, end?: number): string {
    return this.toString(encoding, start, end);
  }

  /**
   * Check equality with another Buffer.
   */
  equals(other: Uint8Array): boolean {
    if (this.length !== other.length) return false;
    for (let i = 0; i < this.length; i++) {
      if (this[i] !== other[i]) return false;
    }
    return true;
  }

  /**
   * Compare with another Buffer.
   */
  compare(target: Uint8Array, targetStart?: number, targetEnd?: number, sourceStart?: number, sourceEnd?: number): number {
    const t = target.subarray(targetStart, targetEnd);
    const s = this.subarray(sourceStart, sourceEnd);
    return BrowserBuffer.compare(s, t);
  }

  /**
   * Copy data to another Buffer.
   */
  copy(target: Uint8Array, targetStart: number = 0, sourceStart: number = 0, sourceEnd: number = this.length): number {
    const slice = this.subarray(sourceStart, sourceEnd);
    target.set(slice, targetStart);
    return slice.length;
  }

  /**
   * Fill the Buffer with a value.
   */
  fill(value: string | number | Uint8Array, offset: number = 0, end: number = this.length, encoding?: string): this {
    if (typeof value === 'string') {
      const buf = BrowserBuffer.from(value, encoding);
      for (let i = offset; i < end; i++) {
        this[i] = buf[i % buf.length];
      }
    } else if (typeof value === 'number') {
      for (let i = offset; i < end; i++) {
        this[i] = value;
      }
    } else if (value instanceof Uint8Array) {
      for (let i = offset; i < end; i++) {
        this[i] = value[i % value.length];
      }
    }
    return this;
  }

  /**
   * Get a slice of the Buffer.
   */
  slice(start: number = 0, end: number = this.length): BrowserBuffer {
    const sliced = super.slice(start, end);
    return new BrowserBuffer(sliced.buffer, sliced.byteOffset, sliced.byteLength);
  }

  /**
   * Get a subarray of the Buffer.
   */
  subarray(start: number = 0, end: number = this.length): BrowserBuffer {
    const sub = super.subarray(start, end);
    return new BrowserBuffer(sub.buffer, sub.byteOffset, sub.byteLength);
  }

  /**
   * Swap bytes in the Buffer (16-bit).
   */
  swap16(): BrowserBuffer {
    if (this.length % 2 !== 0) {
      throw new RangeError('Buffer size must be a multiple of 16-bits');
    }
    for (let i = 0; i < this.length; i += 2) {
      const temp = this[i];
      this[i] = this[i + 1];
      this[i + 1] = temp;
    }
    return this;
  }

  /**
   * Swap bytes in the Buffer (32-bit).
   */
  swap32(): BrowserBuffer {
    if (this.length % 4 !== 0) {
      throw new RangeError('Buffer size must be a multiple of 32-bits');
    }
    for (let i = 0; i < this.length; i += 4) {
      let temp = this[i];
      this[i] = this[i + 3];
      this[i + 3] = temp;
      temp = this[i + 1];
      this[i + 1] = this[i + 2];
      this[i + 2] = temp;
    }
    return this;
  }

  /**
   * Swap bytes in the Buffer (64-bit).
   */
  swap64(): BrowserBuffer {
    if (this.length % 8 !== 0) {
      throw new RangeError('Buffer size must be a multiple of 64-bits');
    }
    for (let i = 0; i < this.length; i += 8) {
      for (let j = 0; j < 4; j++) {
        const temp = this[i + j];
        this[i + j] = this[i + 7 - j];
        this[i + 7 - j] = temp;
      }
    }
    return this;
  }

  /**
   * Get value at specified offset (no bounds checking).
   */
  readUInt8(offset: number): number {
    return this[offset];
  }

  /**
   * Get unsigned 16-bit little-endian value.
   */
  readUInt16LE(offset: number): number {
    return this[offset] | (this[offset + 1] << 8);
  }

  /**
   * Get unsigned 16-bit big-endian value.
   */
  readUInt16BE(offset: number): number {
    return (this[offset] << 8) | this[offset + 1];
  }

  /**
   * Get unsigned 32-bit little-endian value.
   */
  readUInt32LE(offset: number): number {
    return (this[offset] | (this[offset + 1] << 8) | (this[offset + 2] << 16) | (this[offset + 3] * 0x1000000));
  }

  /**
   * Get unsigned 32-bit big-endian value.
   */
  readUInt32BE(offset: number): number {
    return ((this[offset] * 0x1000000) | (this[offset + 1] << 16) | (this[offset + 2] << 8) | this[offset + 3]);
  }

  /**
   * Get signed 8-bit value.
   */
  readInt8(offset: number): number {
    const val = this[offset];
    return val & 0x80 ? val - 0x100 : val;
  }

  /**
   * Get signed 16-bit little-endian value.
   */
  readInt16LE(offset: number): number {
    const val = this[offset] | (this[offset + 1] << 8);
    return val & 0x8000 ? val - 0x10000 : val;
  }

  /**
   * Get signed 16-bit big-endian value.
   */
  readInt16BE(offset: number): number {
    const val = (this[offset] << 8) | this[offset + 1];
    return val & 0x8000 ? val - 0x10000 : val;
  }

  /**
   * Get signed 32-bit little-endian value.
   */
  readInt32LE(offset: number): number {
    return (this[offset] | (this[offset + 1] << 8) | (this[offset + 2] << 16) | (this[offset + 3] << 24));
  }

  /**
   * Get signed 32-bit big-endian value.
   */
  readInt32BE(offset: number): number {
    return ((this[offset] << 24) | (this[offset + 1] << 16) | (this[offset + 2] << 8) | this[offset + 3]);
  }

  /**
   * Get 32-bit little-endian float.
   */
  readFloatLE(offset: number): number {
    const view = new DataView(this.buffer, this.byteOffset + offset, 4);
    return view.getFloat32(0, true);
  }

  /**
   * Get 32-bit big-endian float.
   */
  readFloatBE(offset: number): number {
    const view = new DataView(this.buffer, this.byteOffset + offset, 4);
    return view.getFloat32(0, false);
  }

  /**
   * Get 64-bit little-endian double.
   */
  readDoubleLE(offset: number): number {
    const view = new DataView(this.buffer, this.byteOffset + offset, 8);
    return view.getFloat64(0, true);
  }

  /**
   * Get 64-bit big-endian double.
   */
  readDoubleBE(offset: number): number {
    const view = new DataView(this.buffer, this.byteOffset + offset, 8);
    return view.getFloat64(0, false);
  }

  /**
   * Write unsigned 8-bit value.
   */
  writeUInt8(value: number, offset: number): number {
    this[offset] = value;
    return offset + 1;
  }

  /**
   * Write unsigned 16-bit little-endian value.
   */
  writeUInt16LE(value: number, offset: number): number {
    this[offset] = value;
    this[offset + 1] = value >>> 8;
    return offset + 2;
  }

  /**
   * Write unsigned 16-bit big-endian value.
   */
  writeUInt16BE(value: number, offset: number): number {
    this[offset] = value >>> 8;
    this[offset + 1] = value;
    return offset + 2;
  }

  /**
   * Write unsigned 32-bit little-endian value.
   */
  writeUInt32LE(value: number, offset: number): number {
    this[offset] = value;
    this[offset + 1] = value >>> 8;
    this[offset + 2] = value >>> 16;
    this[offset + 3] = value >>> 24;
    return offset + 4;
  }

  /**
   * Write unsigned 32-bit big-endian value.
   */
  writeUInt32BE(value: number, offset: number): number {
    this[offset] = value >>> 24;
    this[offset + 1] = value >>> 16;
    this[offset + 2] = value >>> 8;
    this[offset + 3] = value;
    return offset + 4;
  }

  /**
   * Write signed 8-bit value.
   */
  writeInt8(value: number, offset: number): number {
    this[offset] = value;
    return offset + 1;
  }

  /**
   * Write signed 16-bit little-endian value.
   */
  writeInt16LE(value: number, offset: number): number {
    this[offset] = value;
    this[offset + 1] = value >>> 8;
    return offset + 2;
  }

  /**
   * Write signed 16-bit big-endian value.
   */
  writeInt16BE(value: number, offset: number): number {
    this[offset] = value >>> 8;
    this[offset + 1] = value;
    return offset + 2;
  }

  /**
   * Write signed 32-bit little-endian value.
   */
  writeInt32LE(value: number, offset: number): number {
    this[offset] = value;
    this[offset + 1] = value >>> 8;
    this[offset + 2] = value >>> 16;
    this[offset + 3] = value >>> 24;
    return offset + 4;
  }

  /**
   * Write signed 32-bit big-endian value.
   */
  writeInt32BE(value: number, offset: number): number {
    this[offset] = value >>> 24;
    this[offset + 1] = value >>> 16;
    this[offset + 2] = value >>> 8;
    this[offset + 3] = value;
    return offset + 4;
  }

  /**
   * Write 32-bit little-endian float.
   */
  writeFloatLE(value: number, offset: number): number {
    const view = new DataView(this.buffer, this.byteOffset + offset, 4);
    view.setFloat32(0, value, true);
    return offset + 4;
  }

  /**
   * Write 32-bit big-endian float.
   */
  writeFloatBE(value: number, offset: number): number {
    const view = new DataView(this.buffer, this.byteOffset + offset, 4);
    view.setFloat32(0, value, false);
    return offset + 4;
  }

  /**
   * Write 64-bit little-endian double.
   */
  writeDoubleLE(value: number, offset: number): number {
    const view = new DataView(this.buffer, this.byteOffset + offset, 8);
    view.setFloat64(0, value, true);
    return offset + 8;
  }

  /**
   * Write 64-bit big-endian double.
   */
  writeDoubleBE(value: number, offset: number): number {
    const view = new DataView(this.buffer, this.byteOffset + offset, 8);
    view.setFloat64(0, value, false);
    return offset + 8;
  }

  /**
   * Convert Buffer to string with encoding.
   */
  private static bufferToString(buf: Uint8Array, encoding: string): string {
    switch (encoding.toLowerCase()) {
      case 'utf8':
      case 'utf-8':
        return new TextDecoder().decode(buf);
      case 'ascii':
        return Array.from(buf).map(b => String.fromCharCode(b & 0x7f)).join('');
      case 'binary':
        return Array.from(buf).map(b => String.fromCharCode(b)).join('');
      case 'hex':
        return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('');
      case 'base64':
        return btoa(Array.from(buf).map(b => String.fromCharCode(b)).join(''));
      case 'base64url':
        return btoa(Array.from(buf).map(b => String.fromCharCode(b)).join(''))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');
      case 'latin1':
        return Array.from(buf).map(b => String.fromCharCode(b)).join('');
      default:
        throw new Error(`Unknown encoding: ${encoding}`);
    }
  }
}

/**
 * Create a buffer module instance.
 */
export function createBufferModule(): any {
  return {
    Buffer: BrowserBuffer,
    kMaxLength: 0x7fffffff,
    kStringMaxLength: 0x7fffffff,
    INSPECT_MAX_BYTES: 50,
    transcode: (source: Uint8Array, fromEncoding: string, toEncoding: string): BrowserBuffer => {
      const str = BrowserBuffer.from(source).toString(fromEncoding);
      return BrowserBuffer.from(str, toEncoding);
    },
    SlowBuffer: BrowserBuffer.allocUnsafeSlow,
    isUtf8: (input: Uint8Array): boolean => {
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(input);
        return true;
      } catch {
        return false;
      }
    },
    isAscii: (input: Uint8Array): boolean => {
      return input.every(b => b < 128);
    },
    atob: (data: string): string => {
      return atob(data);
    },
    btoa: (data: string): string => {
      return btoa(data);
    },
    constants: {
      MAX_LENGTH: 0x7fffffff,
      MAX_STRING_LENGTH: 0x7fffffff,
    },
  };
}
