/**
 * Built-in url module implementation.
 *
 * Provides URL parsing and formatting using the browser's native URL API.
 */

/**
 * URL class that wraps the browser's URL with Node.js compatibility.
 */
export class Url {
  protocol: string = '';
  hostname: string = '';
  port: string = '';
  pathname: string = '';
  search: string = '';
  hash: string = '';
  host: string = '';
  auth: string = '';
  path: string = '';
  href: string = '';
  query: string | Record<string, string> = '';

  /**
   * Parse a URL string.
   */
  parse(urlStr: string, parseQueryString: boolean = false, slashesDenoteHost: boolean = false): Url {
    try {
      const url = new URL(urlStr);

      this.protocol = url.protocol;
      this.hostname = url.hostname;
      this.port = url.port;
      this.pathname = url.pathname;
      this.search = url.search;
      this.hash = url.hash;
      this.host = url.host;
      this.href = url.href;

      // Parse auth
      if (url.username || url.password) {
        this.auth = url.username + (url.password ? ':' + url.password : '');
      }

      // Build path
      this.path = this.pathname + this.search;

      // Parse query string
      if (parseQueryString) {
        this.query = {};
        url.searchParams.forEach((value, key) => {
          (this.query as Record<string, string>)[key] = value;
        });
      } else {
        this.query = this.search.slice(1); // Remove leading ?
      }

      return this;
    } catch (err) {
      // Fallback for invalid URLs
      this.href = urlStr;
      return this;
    }
  }

  /**
   * Format URL back to string.
   */
  format(): string {
    let auth = '';
    if (this.auth) {
      auth = this.auth + '@';
    }

    let port = '';
    if (this.port && this.port !== '80' && this.port !== '443') {
      port = ':' + this.port;
    }

    let search = '';
    if (this.search) {
      search = this.search.startsWith('?') ? this.search : '?' + this.search;
    } else if (typeof this.query === 'object' && Object.keys(this.query).length > 0) {
      search = '?' + new URLSearchParams(this.query as Record<string, string>).toString();
    }

    let hash = '';
    if (this.hash) {
      hash = this.hash.startsWith('#') ? this.hash : '#' + this.hash;
    }

    return `${this.protocol}//${auth}${this.hostname}${port}${this.pathname}${search}${hash}`;
  }

  /**
   * Resolve a relative URL against this URL.
   */
  resolve(relative: string): string {
    try {
      return new URL(relative, this.href).href;
    } catch {
      return relative;
    }
  }
}

/**
 * Parse a URL string.
 */
export function parse(urlStr: string, parseQueryString: boolean = false, slashesDenoteHost: boolean = false): Url {
  const url = new Url();
  return url.parse(urlStr, parseQueryString, slashesDenoteHost);
}

/**
 * Format a URL object back to string.
 */
export function format(urlObj: Url | string, options?: {
  auth?: boolean;
  fragment?: boolean;
  search?: boolean;
  unicode?: boolean;
}): string {
  if (typeof urlObj === 'string') {
    return urlObj;
  }

  if (urlObj instanceof Url) {
    return urlObj.format();
  }

  // Handle plain object format
  const url = new Url();
  Object.assign(url, urlObj);
  return url.format();
}

/**
 * Resolve a URL against a base URL.
 */
export function resolve(from: string, to: string): string {
  try {
    return new URL(to, from).href;
  } catch {
    return to;
  }
}

/**
 * URLSearchParams polyfill (already available in modern browsers).
 */
export const URLSearchParams = globalThis.URLSearchParams;

/**
 * URL class (already available in modern browsers).
 */
export const URL = globalThis.URL;

/**
 * Domain to ASCII.
 */
export function domainToASCII(domain: string): string {
  try {
    return new URL(`http://${domain}`).hostname;
  } catch {
    return domain;
  }
}

/**
 * Domain to Unicode.
 */
export function domainToUnicode(domain: string): string {
  try {
    // Use IDN decoding if available
    const url = new URL(`http://${domain}`);
    return url.hostname;
  } catch {
    return domain;
  }
}

/**
 * Path to file URL.
 */
export function pathToFileURL(path: string): URL {
  // Ensure path starts with /
  const normalizedPath = path.startsWith('/') ? path : '/' + path;
  return new URL(`file://${normalizedPath}`);
}

/**
 * File URL to path.
 */
export function fileURLToPath(url: URL | string): string {
  if (typeof url === 'string') {
    url = new URL(url);
  }

  if (url.protocol !== 'file:') {
    throw new TypeError('URL must be a file URL');
  }

  let path = url.pathname;

  // Decode percent-encoded characters
  path = decodeURIComponent(path);

  // On Windows, handle drive letters
  if (path.length >= 3 && path[1] === ':' && path[2] === '/') {
    // Remove leading slash for Windows paths
    path = path.slice(1);
  }

  return path;
}

/**
 * Check if URL is a file URL.
 */
export function isURL(url: any): boolean {
  try {
    const parsed = new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a url module instance.
 */
export function createUrlModule(): any {
  return {
    URL,
    URLSearchParams,
    Url,
    parse,
    format,
    resolve,
    domainToASCII,
    domainToUnicode,
    pathToFileURL,
    fileURLToPath,
    isURL,
  };
}
