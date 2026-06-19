/**
 * Built-in querystring module implementation.
 *
 * Provides query string parsing and stringifying using the browser's
 * native URLSearchParams API.
 */

/**
 * Default separator character.
 */
const DEFAULT_SEP = '&';

/**
 * Default equal sign character.
 */
const DEFAULT_EQ = '=';

/**
 * Encode a URI component with additional encoding for certain characters.
 */
function encodeURIComponent(str: string): string {
  return globalThis.encodeURIComponent(str)
    .replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

/**
 * Decode a URI component safely.
 */
function decodeURIComponent(str: string): string {
  try {
    return globalThis.decodeURIComponent(str);
  } catch (err) {
    return str;
  }
}

/**
 * Parse a query string into an object.
 */
export function parse(
  str: string,
  sep: string = DEFAULT_SEP,
  eq: string = DEFAULT_EQ,
  options?: {
    maxKeys?: number;
    decodeURIComponent?: (str: string) => string;
  }
): Record<string, string | string[]> {
  const result: Record<string, string | string[]> = {};
  const maxKeys = options?.maxKeys || 1000;
  const decode = options?.decodeURIComponent || decodeURIComponent;

  if (typeof str !== 'string' || str.length === 0) {
    return result;
  }

  // Remove leading ? or # if present
  if (str[0] === '?' || str[0] === '#') {
    str = str.slice(1);
  }

  const pairs = str.split(sep);
  let keysCount = 0;

  for (const pair of pairs) {
    if (keysCount >= maxKeys) {
      break;
    }

    const idx = pair.indexOf(eq);
    let key: string;
    let value: string;

    if (idx === -1) {
      key = decode(pair);
      value = '';
    } else {
      key = decode(pair.slice(0, idx));
      value = decode(pair.slice(idx + 1));
    }

    // Handle array keys (key[])
    if (key.endsWith('[]')) {
      const arrayKey = key.slice(0, -2);
      if (!Array.isArray(result[arrayKey])) {
        result[arrayKey] = [];
      }
      (result[arrayKey] as string[]).push(value);
    } else if (key in result) {
      // Convert to array if key already exists
      if (!Array.isArray(result[key])) {
        result[key] = [result[key] as string];
      }
      (result[key] as string[]).push(value);
    } else {
      result[key] = value;
    }

    keysCount++;
  }

  return result;
}

/**
 * Stringify an object into a query string.
 */
export function stringify(
  obj: Record<string, any>,
  sep: string = DEFAULT_SEP,
  eq: string = DEFAULT_EQ,
  options?: {
    encodeURIComponent?: (str: string) => string;
    sort?: (a: string, b: string) => number;
  }
): string {
  const encode = options?.encodeURIComponent || encodeURIComponent;

  if (obj === null || obj === undefined || typeof obj !== 'object') {
    return '';
  }

  const keys = Object.keys(obj);

  // Sort keys if sort function provided
  if (options?.sort) {
    keys.sort(options.sort);
  }

  const pairs: string[] = [];

  for (const key of keys) {
    const value = obj[key];

    if (value === undefined || value === null) {
      pairs.push(encode(key) + eq);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        pairs.push(encode(key) + eq + encode(String(item)));
      }
    } else if (typeof value === 'object') {
      // Nested objects are stringified as JSON
      pairs.push(encode(key) + eq + encode(JSON.stringify(value)));
    } else {
      pairs.push(encode(key) + eq + encode(String(value)));
    }
  }

  return pairs.join(sep);
}

/**
 * Escape a string for use in a query string.
 */
export function escape(str: string): string {
  return encodeURIComponent(str);
}

/**
 * Unescape a query string value.
 */
export function unescape(str: string): string {
  return decodeURIComponent(str);
}

/**
 * Encode a query string (alias for stringify).
 */
export function encode(obj: Record<string, any>, sep?: string, eq?: string, options?: any): string {
  return stringify(obj, sep, eq, options);
}

/**
 * Decode a query string (alias for parse).
 */
export function decode(str: string, sep?: string, eq?: string, options?: any): Record<string, string | string[]> {
  return parse(str, sep, eq, options);
}

/**
 * Extract query string from URL.
 */
export function extract(url: string): string {
  const idx = url.indexOf('?');
  if (idx === -1) {
    return '';
  }
  return url.slice(idx + 1);
}

/**
 * Parse URL and return query object.
 */
export function parseUrl(url: string): { url: string; query: Record<string, string | string[]> } {
  const idx = url.indexOf('?');
  if (idx === -1) {
    return { url, query: {} };
  }

  return {
    url: url.slice(0, idx),
    query: parse(url.slice(idx + 1)),
  };
}

/**
 * Create a querystring module instance.
 */
export function createQuerystringModule(): any {
  return {
    parse,
    stringify,
    encode,
    decode,
    escape,
    unescape,
    extract,
    parseUrl,
  };
}
