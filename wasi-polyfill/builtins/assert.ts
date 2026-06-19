/**
 * Built-in assert module implementation.
 *
 * Provides assertion functionality compatible with Node.js's assert module.
 */

/**
 * AssertionError class.
 */
export class AssertionError extends Error {
  actual: any;
  expected: any;
  operator: string;
  generatedMessage: boolean;
  code: string;

  constructor(options: {
    message?: string;
    actual?: any;
    expected?: any;
    operator?: string;
    stackStartFn?: Function;
  }) {
    const message = options.message || generateMessage(options.actual, options.expected, options.operator);
    super(message);

    this.name = 'AssertionError';
    this.actual = options.actual;
    this.expected = options.expected;
    this.operator = options.operator || '';
    this.generatedMessage = !options.message;
    this.code = 'ERR_ASSERTION';

    if (Error.captureStackTrace && options.stackStartFn) {
      Error.captureStackTrace(this, options.stackStartFn);
    }
  }
}

/**
 * Generate assertion error message.
 */
function generateMessage(actual: any, expected: any, operator?: string): string {
  if (operator === 'deepEqual' || operator === 'strictDeepEqual') {
    return `Expected values to be deeply equal:\n\nActual:\n${JSON.stringify(actual)}\n\nExpected:\n${JSON.stringify(expected)}`;
  }
  if (operator === 'notDeepEqual' || operator === 'notStrictEqual') {
    return `Expected values to be not equal:\n\nActual:\n${JSON.stringify(actual)}\n\nExpected:\n${JSON.stringify(expected)}`;
  }
  return `${actual} ${operator} ${expected}`;
}

/**
 * Assert that value is truthy.
 */
export function ok(value: any, message?: string | Error): void {
  if (!value) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual: value,
      expected: true,
      operator: '==',
      stackStartFn: ok,
    });
  }
}

/**
 * Assert equality (loose).
 */
export function equal(actual: any, expected: any, message?: string | Error): void {
  if (actual != expected) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual,
      expected,
      operator: '==',
      stackStartFn: equal,
    });
  }
}

/**
 * Assert strict equality (===).
 */
export function strictEqual(actual: any, expected: any, message?: string | Error): void {
  if (actual !== expected) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual,
      expected,
      operator: '===',
      stackStartFn: strictEqual,
    });
  }
}

/**
 * Assert not equality (loose).
 */
export function notEqual(actual: any, expected: any, message?: string | Error): void {
  if (actual == expected) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual,
      expected,
      operator: '!=',
      stackStartFn: notEqual,
    });
  }
}

/**
 * Assert not strict equality (!==).
 */
export function notStrictEqual(actual: any, expected: any, message?: string | Error): void {
  if (actual === expected) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual,
      expected,
      operator: '!==',
      stackStartFn: notStrictEqual,
    });
  }
}

/**
 * Deep equality check.
 */
function deepEqual(actual: any, expected: any): boolean {
  if (actual === expected) {
    return true;
  }

  if (actual === null || expected === null) {
    return false;
  }

  if (typeof actual !== 'object' || typeof expected !== 'object') {
    return actual === expected;
  }

  if (Array.isArray(actual) !== Array.isArray(expected)) {
    return false;
  }

  const keysA = Object.keys(actual);
  const keysB = Object.keys(expected);

  if (keysA.length !== keysB.length) {
    return false;
  }

  for (const key of keysA) {
    if (!keysB.includes(key)) {
      return false;
    }
    if (!deepEqual(actual[key], expected[key])) {
      return false;
    }
  }

  return true;
}

/**
 * Assert deep equality.
 */
export function deepStrictEqual(actual: any, expected: any, message?: string | Error): void {
  if (!deepEqual(actual, expected)) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual,
      expected,
      operator: 'deepStrictEqual',
      stackStartFn: deepStrictEqual,
    });
  }
}

/**
 * Assert not deep equality.
 */
export function notDeepStrictEqual(actual: any, expected: any, message?: string | Error): void {
  if (deepEqual(actual, expected)) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual,
      expected,
      operator: 'notDeepStrictEqual',
      stackStartFn: notDeepStrictEqual,
    });
  }
}

/**
 * Assert that value is true.
 */
export function ok_true(value: any, message?: string | Error): void {
  if (value !== true) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual: value,
      expected: true,
      operator: '===',
      stackStartFn: ok_true,
    });
  }
}

/**
 * Assert that value is false.
 */
export function ok_false(value: any, message?: string | Error): void {
  if (value !== false) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual: value,
      expected: false,
      operator: '===',
      stackStartFn: ok_false,
    });
  }
}

/**
 * Assert that function throws.
 */
export function throws(fn: Function, error?: any, message?: string | Error): void {
  if (typeof fn !== 'function') {
    throw new TypeError('First argument must be a function');
  }

  let threw = false;
  let actualError: any;

  try {
    fn();
  } catch (err) {
    threw = true;
    actualError = err;
  }

  if (!threw) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual: undefined,
      expected: error || 'an error',
      operator: 'throws',
      stackStartFn: throws,
    });
  }

  if (error !== undefined) {
    if (typeof error === 'function') {
      if (!(actualError instanceof error)) {
        throw new AssertionError({
          message: message instanceof Error ? message.message : message,
          actual: actualError,
          expected: error,
          operator: 'throws',
          stackStartFn: throws,
        });
      }
    } else if (typeof error === 'object' && error !== null) {
      if (!deepEqual(actualError, error)) {
        throw new AssertionError({
          message: message instanceof Error ? message.message : message,
          actual: actualError,
          expected: error,
          operator: 'throws',
          stackStartFn: throws,
        });
      }
    } else if (typeof error === 'string') {
      if (actualError?.message !== error) {
        throw new AssertionError({
          message: message instanceof Error ? message.message : message,
          actual: actualError,
          expected: error,
          operator: 'throws',
          stackStartFn: throws,
        });
      }
    }
  }
}

/**
 * Assert that function does not throw.
 */
export function doesNotThrow(fn: Function, message?: string | Error): void {
  if (typeof fn !== 'function') {
    throw new TypeError('First argument must be a function');
  }

  try {
    fn();
  } catch (err) {
    throw new AssertionError({
      message: message instanceof Error ? message.message : message,
      actual: err,
      expected: undefined,
      operator: 'doesNotThrow',
      stackStartFn: doesNotThrow,
    });
  }
}

/**
 * Assert that value is truthy (alias for ok).
 */
export function assert(value: any, message?: string | Error): void {
  ok(value, message);
}

/**
 * Assert strict mode (returns strict assertion functions).
 */
export function strict(): typeof assert {
  return Object.assign(
    (value: any, message?: string | Error) => ok(value, message),
    {
      ok: (value: any, message?: string | Error) => ok(value, message),
      equal: (actual: any, expected: any, message?: string | Error) => strictEqual(actual, expected, message),
      notEqual: (actual: any, expected: any, message?: string | Error) => notStrictEqual(actual, expected, message),
      deepEqual: (actual: any, expected: any, message?: string | Error) => deepStrictEqual(actual, expected, message),
      notDeepEqual: (actual: any, expected: any, message?: string | Error) => notDeepStrictEqual(actual, expected, message),
      strictEqual: (actual: any, expected: any, message?: string | Error) => strictEqual(actual, expected, message),
      notStrictEqual: (actual: any, expected: any, message?: string | Error) => notStrictEqual(actual, expected, message),
      throws: (fn: Function, error?: any, message?: string | Error) => throws(fn, error, message),
      doesNotThrow: (fn: Function, message?: string | Error) => doesNotThrow(fn, message),
      fail: (message?: string | Error) => {
        throw new AssertionError({
          message: message instanceof Error ? message.message : message || 'Failed',
          operator: 'fail',
        });
      },
      ifError: (err: any) => {
        if (err) {
          throw err;
        }
      },
      match: (actual: string, regexp: RegExp, message?: string | Error) => {
        if (!regexp.test(actual)) {
          throw new AssertionError({
            message: message instanceof Error ? message.message : message,
            actual,
            expected: regexp,
            operator: 'match',
          });
        }
      },
      doesNotMatch: (actual: string, regexp: RegExp, message?: string | Error) => {
        if (regexp.test(actual)) {
          throw new AssertionError({
            message: message instanceof Error ? message.message : message,
            actual,
            expected: regexp,
            operator: 'doesNotMatch',
          });
        }
      },
      rejects: async (asyncFn: Function, error?: any, message?: string | Error) => {
        if (typeof asyncFn !== 'function') {
          throw new TypeError('First argument must be a function');
        }

        let threw = false;
        let actualError: any;

        try {
          await asyncFn();
        } catch (err) {
          threw = true;
          actualError = err;
        }

        if (!threw) {
          throw new AssertionError({
            message: message instanceof Error ? message.message : message,
            actual: undefined,
            expected: error || 'an error',
            operator: 'rejects',
          });
        }

        if (error !== undefined) {
          if (typeof error === 'function') {
            if (!(actualError instanceof error)) {
              throw new AssertionError({
                message: message instanceof Error ? message.message : message,
                actual: actualError,
                expected: error,
                operator: 'rejects',
              });
            }
          }
        }
      },
      doesNotReject: async (asyncFn: Function, message?: string | Error) => {
        if (typeof asyncFn !== 'function') {
          throw new TypeError('First argument must be a function');
        }

        try {
          await asyncFn();
        } catch (err) {
          throw new AssertionError({
            message: message instanceof Error ? message.message : message,
            actual: err,
            expected: undefined,
            operator: 'doesNotReject',
          });
        }
      },
    }
  ) as any;
}

/**
 * Create an assert module instance.
 */
export function createAssertModule(): any {
  return {
    ok,
    assert,
    equal,
    notEqual,
    strictEqual,
    notStrictEqual,
    deepEqual,
    deepStrictEqual,
    notDeepStrictEqual,
    throws,
    doesNotThrow,
    strict,
    AssertionError,
    fail: (message?: string | Error) => {
      throw new AssertionError({
        message: message instanceof Error ? message.message : message || 'Failed',
        operator: 'fail',
      });
    },
    ifError: (err: any) => {
      if (err) {
        throw err;
      }
    },
    match: (actual: string, regexp: RegExp, message?: string | Error) => {
      if (!regexp.test(actual)) {
        throw new AssertionError({
          message: message instanceof Error ? message.message : message,
          actual,
          expected: regexp,
          operator: 'match',
        });
      }
    },
    doesNotMatch: (actual: string, regexp: RegExp, message?: string | Error) => {
      if (regexp.test(actual)) {
        throw new AssertionError({
          message: message instanceof Error ? message.message : message,
          actual,
          expected: regexp,
          operator: 'doesNotMatch',
        });
      }
    },
    rejects: async (asyncFn: Function, error?: any, message?: string | Error) => {
      if (typeof asyncFn !== 'function') {
        throw new TypeError('First argument must be a function');
      }

      let threw = false;
      let actualError: any;

      try {
        await asyncFn();
      } catch (err) {
        threw = true;
        actualError = err;
      }

      if (!threw) {
        throw new AssertionError({
          message: message instanceof Error ? message.message : message,
          actual: undefined,
          expected: error || 'an error',
          operator: 'rejects',
        });
      }

      if (error !== undefined) {
        if (typeof error === 'function') {
          if (!(actualError instanceof error)) {
            throw new AssertionError({
              message: message instanceof Error ? message.message : message,
              actual: actualError,
              expected: error,
              operator: 'rejects',
            });
          }
        }
      }
    },
    doesNotReject: async (asyncFn: Function, message?: string | Error) => {
      if (typeof asyncFn !== 'function') {
        throw new TypeError('First argument must be a function');
      }

      try {
        await asyncFn();
      } catch (err) {
        throw new AssertionError({
          message: message instanceof Error ? message.message : message,
          actual: err,
          expected: undefined,
          operator: 'doesNotReject',
        });
      }
    },
  };
}
