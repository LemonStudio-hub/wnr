/**
 * Built-in crypto module implementation.
 *
 * Provides cryptographic functionality by wrapping the browser's native
 * Web Crypto API (crypto.subtle).
 */

/**
 * Get the browser's crypto object.
 */
const getBrowserCrypto = (): Crypto => {
  if (typeof globalThis.crypto !== 'undefined') {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is not available');
};

/**
 * Generate random bytes.
 */
export function randomBytes(size: number): Uint8Array {
  const crypto = getBrowserCrypto();
  return crypto.getRandomValues(new Uint8Array(size));
}

/**
 * Generate random bytes (callback version).
 */
export function randomBytesCb(size: number, callback: (err: Error | null, buf: Uint8Array) => void): void {
  try {
    const buf = randomBytes(size);
    callback(null, buf);
  } catch (err) {
    callback(err as Error, new Uint8Array(0));
  }
}

/**
 * Generate random UUID.
 */
export function randomUUID(): string {
  const crypto = getBrowserCrypto();
  return crypto.randomUUID();
}

/**
 * Generate random integers.
 */
export function randomInt(min: number, max?: number): number {
  if (max === undefined) {
    max = min;
    min = 0;
  }

  if (min >= max) {
    throw new RangeError('min must be less than max');
  }

  const range = max - min;
  const bytes = randomBytes(4);
  const value = new DataView(bytes.buffer).getUint32(0, true);
  return min + (value % range);
}

/**
 * Generate random fill.
 */
export function randomFill(buffer: Uint8Array, offset: number = 0, size?: number, callback?: (err: Error | null, buf: Uint8Array) => void): void {
  if (typeof size === 'function') {
    callback = size;
    size = undefined;
  }

  const fillSize = size ?? buffer.length - offset;
  const fillBuffer = buffer.subarray(offset, offset + fillSize);

  try {
    randomBytes(fillSize).forEach((byte, i) => {
      fillBuffer[i] = byte;
    });

    if (callback) {
      callback(null, buffer);
    }
  } catch (err) {
    if (callback) {
      callback(err as Error, buffer);
    }
  }
}

/**
 * Create a hash object.
 */
export class Hash {
  private _algorithm: string;
  private _data: Uint8Array[] = [];

  constructor(algorithm: string) {
    this._algorithm = algorithm.toLowerCase().replace('-', '');
  }

  /**
   * Update the hash with data.
   */
  update(data: string | Uint8Array, inputEncoding?: string): this {
    if (typeof data === 'string') {
      const encoder = new TextEncoder();
      this._data.push(encoder.encode(data));
    } else {
      this._data.push(data);
    }
    return this;
  }

  /**
   * Calculate the digest.
   */
  async digest(encoding?: string): Promise<string | Uint8Array> {
    const crypto = getBrowserCrypto();

    // Concatenate all data
    const totalLength = this._data.reduce((acc, buf) => acc + buf.length, 0);
    const combined = new Uint8Array(totalLength);
    let offset = 0;
    for (const buf of this._data) {
      combined.set(buf, offset);
      offset += buf.length;
    }

    // Calculate hash
    const hashBuffer = await crypto.subtle.digest(this._algorithm, combined);
    const hashArray = new Uint8Array(hashBuffer);

    // Return based on encoding
    if (encoding === 'hex') {
      return Array.from(hashArray).map(b => b.toString(16).padStart(2, '0')).join('');
    } else if (encoding === 'base64') {
      return btoa(String.fromCharCode(...hashArray));
    } else if (encoding === 'base64url') {
      return btoa(String.fromCharCode(...hashArray))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    }

    return hashArray;
  }

  /**
   * Calculate the digest synchronously (not supported in browser).
   */
  digestSync(encoding?: string): never {
    throw new Error('Synchronous digest is not supported in the browser. Use async digest() instead.');
  }
}

/**
 * Create a hash object.
 */
export function createHash(algorithm: string): Hash {
  return new Hash(algorithm);
}

/**
 * Create an HMAC object.
 */
export class Hmac {
  private _algorithm: string;
  private _key: Uint8Array;
  private _data: Uint8Array[] = [];

  constructor(algorithm: string, key: string | Uint8Array) {
    this._algorithm = algorithm.toLowerCase().replace('-', '');
    if (typeof key === 'string') {
      const encoder = new TextEncoder();
      this._key = encoder.encode(key);
    } else {
      this._key = key;
    }
  }

  /**
   * Update the HMAC with data.
   */
  update(data: string | Uint8Array, inputEncoding?: string): this {
    if (typeof data === 'string') {
      const encoder = new TextEncoder();
      this._data.push(encoder.encode(data));
    } else {
      this._data.push(data);
    }
    return this;
  }

  /**
   * Calculate the HMAC digest.
   */
  async digest(encoding?: string): Promise<string | Uint8Array> {
    const crypto = getBrowserCrypto();

    // Concatenate all data
    const totalLength = this._data.reduce((acc, buf) => acc + buf.length, 0);
    const combined = new Uint8Array(totalLength);
    let offset = 0;
    for (const buf of this._data) {
      combined.set(buf, offset);
      offset += buf.length;
    }

    // Import key
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      this._key,
      { name: 'HMAC', hash: this._algorithm },
      false,
      ['sign']
    );

    // Calculate HMAC
    const signature = await crypto.subtle.sign('HMAC', cryptoKey, combined);
    const hmacArray = new Uint8Array(signature);

    // Return based on encoding
    if (encoding === 'hex') {
      return Array.from(hmacArray).map(b => b.toString(16).padStart(2, '0')).join('');
    } else if (encoding === 'base64') {
      return btoa(String.fromCharCode(...hmacArray));
    } else if (encoding === 'base64url') {
      return btoa(String.fromCharCode(...hmacArray))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    }

    return hmacArray;
  }

  /**
   * Calculate the HMAC digest synchronously (not supported in browser).
   */
  digestSync(encoding?: string): never {
    throw new Error('Synchronous HMAC digest is not supported in the browser. Use async digest() instead.');
  }
}

/**
 * Create an HMAC object.
 */
export function createHmac(algorithm: string, key: string | Uint8Array): Hmac {
  return new Hmac(algorithm, key);
}

/**
 * Scrypt key derivation.
 */
export async function scrypt(password: string | Uint8Array, salt: string | Uint8Array, keylen: number, options?: {
  N?: number;
  r?: number;
  p?: number;
  maxmem?: number;
}): Promise<Uint8Array> {
  const crypto = getBrowserCrypto();

  const encoder = new TextEncoder();
  const passwordBuf = typeof password === 'string' ? encoder.encode(password) : password;
  const saltBuf = typeof salt === 'string' ? encoder.encode(salt) : salt;

  // Import password as key
  const key = await crypto.subtle.importKey(
    'raw',
    passwordBuf,
    'PBKDF2',
    false,
    ['deriveBits']
  );

  // Derive bits using PBKDF2 (as a substitute for scrypt)
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuf,
      iterations: options?.N || 16384,
      hash: 'SHA-256',
    },
    key,
    keylen * 8
  );

  return new Uint8Array(derivedBits);
}

/**
 * PBKDF2 key derivation.
 */
export async function pbkdf2(password: string | Uint8Array, salt: string | Uint8Array, iterations: number, keylen: number, digest: string): Promise<Uint8Array> {
  const crypto = getBrowserCrypto();

  const encoder = new TextEncoder();
  const passwordBuf = typeof password === 'string' ? encoder.encode(password) : password;
  const saltBuf = typeof salt === 'string' ? encoder.encode(salt) : salt;

  // Import password as key
  const key = await crypto.subtle.importKey(
    'raw',
    passwordBuf,
    'PBKDF2',
    false,
    ['deriveBits']
  );

  // Derive bits
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuf,
      iterations,
      hash: digest.toUpperCase().replace('-', ''),
    },
    key,
    keylen * 8
  );

  return new Uint8Array(derivedBits);
}

/**
 * Generate RSA key pair.
 */
export async function generateKeyPair(type: 'rsa' | 'rsa-pss' | 'ec', options?: any): Promise<{ publicKey: any; privateKey: any }> {
  const crypto = getBrowserCrypto();

  let algorithm: any;
  let keyUsages: KeyUsage[];

  switch (type) {
    case 'rsa':
    case 'rsa-pss':
      algorithm = {
        name: type === 'rsa' ? 'RSASSA-PKCS1-v1_5' : 'RSA-PSS',
        modulusLength: options?.modulusLength || 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: options?.hash || 'SHA-256',
      };
      keyUsages = ['sign', 'verify'];
      break;

    case 'ec':
      algorithm = {
        name: 'ECDSA',
        namedCurve: options?.namedCurve || 'P-256',
      };
      keyUsages = ['sign', 'verify'];
      break;

    default:
      throw new Error(`Unsupported key type: ${type}`);
  }

  const keyPair = await crypto.subtle.generateKey(algorithm, true, keyUsages);

  return {
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
  };
}

/**
 * Sign data.
 */
export async function sign(algorithm: string, data: Uint8Array, key: CryptoKey): Promise<Uint8Array> {
  const crypto = getBrowserCrypto();

  let algo: any;
  if (algorithm === 'RSA-SHA256' || algorithm === 'sha256') {
    algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  } else if (algorithm === 'RSA-SHA384' || algorithm === 'sha384') {
    algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' };
  } else if (algorithm === 'RSA-SHA512' || algorithm === 'sha512') {
    algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' };
  } else {
    algo = algorithm;
  }

  const signature = await crypto.subtle.sign(algo, key, data);
  return new Uint8Array(signature);
}

/**
 * Verify signature.
 */
export async function verify(algorithm: string, data: Uint8Array, key: CryptoKey, signature: Uint8Array): Promise<boolean> {
  const crypto = getBrowserCrypto();

  let algo: any;
  if (algorithm === 'RSA-SHA256' || algorithm === 'sha256') {
    algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  } else if (algorithm === 'RSA-SHA384' || algorithm === 'sha384') {
    algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' };
  } else if (algorithm === 'RSA-SHA512' || algorithm === 'sha512') {
    algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' };
  } else {
    algo = algorithm;
  }

  return crypto.subtle.verify(algo, key, signature, data);
}

/**
 * Cipher class for encryption.
 */
export class Cipher {
  private _algorithm: string;
  private _key: CryptoKey;
  private _iv: Uint8Array;

  constructor(algorithm: string, key: CryptoKey, iv: Uint8Array) {
    this._algorithm = algorithm;
    this._key = key;
    this._iv = iv;
  }

  /**
   * Encrypt data.
   */
  async encrypt(data: Uint8Array): Promise<Uint8Array> {
    const crypto = getBrowserCrypto();
    const encrypted = await crypto.subtle.encrypt(
      { name: this._algorithm, iv: this._iv },
      this._key,
      data
    );
    return new Uint8Array(encrypted);
  }

  /**
   * Decrypt data.
   */
  async decrypt(data: Uint8Array): Promise<Uint8Array> {
    const crypto = getBrowserCrypto();
    const decrypted = await crypto.subtle.decrypt(
      { name: this._algorithm, iv: this._iv },
      this._key,
      data
    );
    return new Uint8Array(decrypted);
  }
}

/**
 * Create a cipher.
 */
export async function createCipheriv(algorithm: string, key: Uint8Array, iv: Uint8Array): Promise<Cipher> {
  const crypto = getBrowserCrypto();

  let algo: string;
  if (algorithm.startsWith('aes-')) {
    algo = 'AES-CBC';
  } else {
    throw new Error(`Unsupported algorithm: ${algorithm}`);
  }

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    algo,
    false,
    ['encrypt', 'decrypt']
  );

  return new Cipher(algo, cryptoKey, iv);
}

/**
 * Constants and utilities.
 */
export const constants = {
  OPENSSL_VERSION_NUMBER: 0,
  SSL_OP_ALL: 0,
  SSL_OP_NO_SSLv2: 0,
  SSL_OP_NO_SSLv3: 0,
  SSL_OP_NO_TLSv1: 0,
  SSL_OP_NO_TLSv1_1: 0,
  SSL_OP_NO_TLSv1_2: 0,
  SSL_OP_NO_TLSv1_3: 0,
  RSA_PKCS1_PADDING: 1,
  RSA_NO_PADDING: 3,
  RSA_PKCS1_OAEP_PADDING: 4,
  RSA_X931_PADDING: 5,
  RSA_PKCS1_PSS_PADDING: 6,
  POINT_CONVERSION_COMPRESSED: 2,
  POINT_CONVERSION_UNCOMPRESSED: 4,
  POINT_CONVERSION_HYBRID: 6,
};

/**
 * Create a crypto module instance.
 */
export function createCryptoModule(): any {
  return {
    randomBytes,
    randomFill,
    randomFillSync: randomFill,
    randomInt,
    randomUUID,
    createHash,
    createHmac,
    Hash,
    Hmac,
    scrypt,
    pbkdf2,
    generateKeyPair,
    sign,
    verify,
    createCipheriv,
    Cipher,
    constants,
    // Aliases
    getHashes: () => ['sha256', 'sha384', 'sha512', 'md5', 'sha1'],
    getCiphers: () => ['aes-128-cbc', 'aes-192-cbc', 'aes-256-cbc'],
    // Timing safe equal
    timingSafeEqual: (a: Uint8Array, b: Uint8Array): boolean => {
      if (a.length !== b.length) {
        throw new Error('Input buffers must have the same length');
      }
      let result = 0;
      for (let i = 0; i < a.length; i++) {
        result |= a[i] ^ b[i];
      }
      return result === 0;
    },
    // Certificate functions (stubs)
    createPublicKey: (key: any) => key,
    createPrivateKey: (key: any) => key,
    createSecretKey: (key: Uint8Array) => key,
    // Diffie-Hellman (stubs)
    createDiffieHellman: () => { throw new Error('DiffieHellman is not supported in browser'); },
    createDiffieHellmanGroup: () => { throw new Error('DiffieHellmanGroup is not supported in browser'); },
    getDiffieHellman: () => { throw new Error('getDiffieHellman is not supported in browser'); },
    // ECDH (stubs)
    createECDH: () => { throw new Error('ECDH is not supported in browser'); },
    // Key export/import (simplified)
    KeyObject: class KeyObject {},
  };
}
