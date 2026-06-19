/**
 * Built-in util module implementation.
 *
 * Provides basic utility functions for the browser environment.
 */

/**
 * Format a string with arguments.
 * Simplified version of Node.js's util.format.
 */
export function format(f: string, ...args: any[]): string {
  if (typeof f !== 'string') {
    return [f, ...args].map((v: any) => inspect(v)).join(' ');
  }

  let i = 0;
  let str = f.replace(/%[sdj%]/g, (match) => {
    if (i >= args.length) return match;
    switch (match) {
      case '%s':
        return String(args[i++]);
      case '%d':
        return Number(args[i++]).toString();
      case '%j':
        try {
          return JSON.stringify(args[i++]);
        } catch {
          return '[Circular]';
        }
      case '%%':
        return '%';
      default:
        return match;
    }
  });

  for (; i < args.length; i++) {
    const arg = args[i];
    if (arg === null || typeof arg === 'object') {
      str += ' ' + inspect(arg);
    } else {
      str += ' ' + String(arg);
    }
  }

  return str;
}

/**
 * Inspect an object for debugging.
 * Simplified version of Node.js's util.inspect.
 */
export function inspect(obj: any, options?: {
  showHidden?: boolean;
  depth?: number | null;
  colors?: boolean;
  customInspect?: boolean;
  showProxy?: boolean;
  maxArrayLength?: number;
  breakLength?: number;
  compact?: boolean;
  sorted?: boolean;
  getters?: boolean;
}): string {
  const opts = {
    showHidden: false,
    depth: 2,
    colors: false,
    customInspect: true,
    showProxy: false,
    maxArrayLength: 100,
    breakLength: 60,
    compact: true,
    sorted: false,
    getters: false,
    ...options,
  };

  return inspectValue(obj, opts, new WeakSet());
}

function inspectValue(
  obj: any,
  opts: any,
  seen: WeakSet<object>,
  depth: number = 0
): string {
  if (obj === null) return 'null';
  if (obj === undefined) return 'undefined';
  if (typeof obj === 'boolean') return obj.toString();
  if (typeof obj === 'number') return obj.toString();
  if (typeof obj === 'string') return `'${obj}'`;
  if (typeof obj === 'symbol') return obj.toString();
  if (typeof obj === 'function') {
    return `[Function: ${obj.name || 'anonymous'}]`;
  }

  if (typeof obj === 'object') {
    if (seen.has(obj)) return '[Circular]';
    seen.add(obj);

    if (depth >= (opts.depth ?? 2)) {
      if (Array.isArray(obj)) return '[Array]';
      return '[Object]';
    }

    if (Array.isArray(obj)) {
      if (obj.length === 0) return '[]';
      const items = obj
        .slice(0, opts.maxArrayLength)
        .map((item) => inspectValue(item, opts, seen, depth + 1));
      if (obj.length > opts.maxArrayLength) {
        items.push(`... ${obj.length - opts.maxArrayLength} more items`);
      }
      return `[ ${items.join(', ')} ]`;
    }

    if (obj instanceof Date) return obj.toISOString();
    if (obj instanceof RegExp) return obj.toString();
    if (obj instanceof Error) return obj.stack || obj.toString();

    const keys = Object.keys(obj);
    if (keys.length === 0) return '{}';

    const pairs = keys.map((key) => {
      const value = inspectValue(obj[key], opts, seen, depth + 1);
      return `${key}: ${value}`;
    });

    if (opts.sorted) pairs.sort();

    return `{ ${pairs.join(', ')} }`;
  }

  return String(obj);
}

/**
 * Check if a value is an array.
 */
export function isArray(value: any): boolean {
  return Array.isArray(value);
}

/**
 * Check if a value is a boolean.
 */
export function isBoolean(value: any): boolean {
  return typeof value === 'boolean';
}

/**
 * Check if a value is null.
 */
export function isNull(value: any): boolean {
  return value === null;
}

/**
 * Check if a value is null or undefined.
 */
export function isNullOrUndefined(value: any): boolean {
  return value === null || value === undefined;
}

/**
 * Check if a value is a number.
 */
export function isNumber(value: any): boolean {
  return typeof value === 'number';
}

/**
 * Check if a value is a string.
 */
export function isString(value: any): boolean {
  return typeof value === 'string';
}

/**
 * Check if a value is a symbol.
 */
export function isSymbol(value: any): boolean {
  return typeof value === 'symbol';
}

/**
 * Check if a value is undefined.
 */
export function isUndefined(value: any): boolean {
  return value === undefined;
}

/**
 * Check if a value is an object.
 */
export function isObject(value: any): boolean {
  return value !== null && typeof value === 'object';
}

/**
 * Check if a value is a function.
 */
export function isFunction(value: any): boolean {
  return typeof value === 'function';
}

/**
 * Check if a value is a primitive.
 */
export function isPrimitive(value: any): boolean {
  return (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    typeof value === 'number' ||
    typeof value === 'string' ||
    typeof value === 'symbol'
  );
}

/**
 * Check if a value is an Error.
 */
export function isError(value: any): boolean {
  return value instanceof Error;
}

/**
 * Check if a value is a RegExp.
 */
export function isRegExp(value: any): boolean {
  return value instanceof RegExp;
}

/**
 * Check if a value is a Date.
 */
export function isDate(value: any): boolean {
  return value instanceof Date;
}

/**
 * Promisify a callback-style function.
 */
export function promisify(fn: Function): Function {
  return function (...args: any[]) {
    return new Promise((resolve, reject) => {
      fn(...args, (err: Error | null, ...result: any[]) => {
        if (err) {
          reject(err);
        } else if (result.length <= 1) {
          resolve(result[0]);
        } else {
          resolve(result);
        }
      });
    });
  };
}

/**
 * Callbackify a promise-style function.
 */
export function callbackify(fn: Function): Function {
  return function (...args: any[]) {
    const callback = args.pop();
    fn(...args)
      .then((result: any) => callback(null, result))
      .catch(callback);
  };
}

/**
 * Create a deprecation warning.
 */
export function deprecate(fn: Function, msg: string, code?: string): Function {
  let warned = false;
  return function (...args: any[]) {
    if (!warned) {
      warned = true;
      console.warn(`DeprecationWarning: ${msg}`);
    }
    return fn(...args);
  } as Function;
}

/**
 * Inherit prototype from one constructor to another.
 */
export function inherits(ctor: Function, superCtor: Function): void {
  if (ctor === undefined || ctor === null) {
    throw new TypeError('The constructor to "inherits" must not be null or undefined');
  }

  if (superCtor === undefined || superCtor === null) {
    throw new TypeError('The super constructor to "inherits" must not be null or undefined');
  }

  if (superCtor.prototype === undefined) {
    throw new TypeError('The super constructor to "inherits" must have a prototype');
  }

  (ctor as any).super_ = superCtor;
  ctor.prototype = Object.create(superCtor.prototype, {
    constructor: {
      value: ctor,
      enumerable: false,
      writable: true,
      configurable: true,
    },
  });
}

/**
 * Create a util module instance.
 */
export function createUtilModule(): typeof import('util') {
  return {
    format,
    inspect,
    isArray,
    isBoolean,
    isNull,
    isNullOrUndefined,
    isNumber,
    isString,
    isSymbol,
    isUndefined,
    isObject,
    isFunction,
    isPrimitive,
    isError,
    isRegExp,
    isDate,
    promisify,
    callbackify,
    deprecate,
    inherits,
    // Additional properties that may be expected
    _extend: (target: any, source: any) => Object.assign(target, source),
    debuglog: (section: string) => {
      const debugEnabled = typeof process !== 'undefined' && process.env?.NODE_DEBUG?.includes(section);
      return debugEnabled
        ? (...args: any[]) => console.error(`[${section}]`, format('%s', ...args))
        : () => {};
    },
    log: (msg: string) => {
      console.log(`${new Date().toISOString()} - ${msg}`);
    },
  } as any;
}
