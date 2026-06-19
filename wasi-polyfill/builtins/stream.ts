/**
 * Built-in stream module implementation.
 *
 * Provides stream functionality using the browser's native ReadableStream
 * and a minimal implementation of Node.js streams.
 */
import { EventEmitter } from './events';

/**
 * Base Stream class.
 */
export class Stream extends EventEmitter {
  constructor() {
    super();
  }

  /**
   * Pipe readable stream to writable stream.
   */
  pipe(dest: any, options?: { end?: boolean }): any {
    const { end = true } = options || {};

    this.on('data', (chunk: any) => {
      const canContinue = dest.write(chunk);
      if (!canContinue) {
        this.pause();
      }
    });

    dest.on('drain', () => {
      this.resume();
    });

    this.on('end', () => {
      if (end) {
        dest.end();
      }
    });

    this.on('error', (err: Error) => {
      dest.emit('error', err);
    });

    dest.emit('pipe', this);
    return dest;
  }
}

/**
 * Readable stream implementation.
 */
export class Readable extends Stream {
  protected _readableState: {
    buffer: any[];
    length: number;
    highWaterMark: number;
    ended: boolean;
    flowing: boolean;
    reading: boolean;
    needReadable: boolean;
    destroyed: boolean;
  };

  constructor(options: any = {}) {
    super();
    this._readableState = {
      buffer: [],
      length: 0,
      highWaterMark: options.highWaterMark || 16384,
      ended: false,
      flowing: false,
      reading: false,
      needReadable: false,
      destroyed: false,
    };
  }

  /**
   * Read data from the stream.
   */
  read(size?: number): any {
    if (this._readableState.destroyed) {
      return null;
    }

    if (this._readableState.buffer.length === 0) {
      if (this._readableState.ended) {
        return null;
      }
      this._readableState.needReadable = true;
      return null;
    }

    const chunk = this._readableState.buffer.shift();
    this._readableState.length -= chunk.length;

    if (this._readableState.length < this._readableState.highWaterMark) {
      this._readableState.reading = false;
      this.emit('readable');
    }

    return chunk;
  }

  /**
   * Push data into the readable stream.
   */
  push(chunk: any, encoding?: string): boolean {
    if (this._readableState.destroyed) {
      return false;
    }

    if (chunk === null) {
      this._readableState.ended = true;
      this.emit('end');
      return false;
    }

    this._readableState.buffer.push(chunk);
    this._readableState.length += chunk.length;

    if (this._readableState.flowing) {
      this.emit('data', chunk);
    } else if (this._readableState.needReadable) {
      this._readableState.needReadable = false;
      this.emit('readable');
    }

    return this._readableState.length < this._readableState.highWaterMark;
  }

  /**
   * Start flowing the stream.
   */
  resume(): this {
    if (this._readableState.destroyed) {
      return this;
    }

    this._readableState.flowing = true;

    let chunk;
    while ((chunk = this.read()) !== null) {
      this.emit('data', chunk);
    }

    return this;
  }

  /**
   * Pause the stream.
   */
  pause(): this {
    if (this._readableState.destroyed) {
      return this;
    }

    this._readableState.flowing = false;
    return this;
  }

  /**
   * Check if the stream is paused.
   */
  isPaused(): boolean {
    return !this._readableState.flowing;
  }

  /**
   * Unpipe from destination.
   */
  unpipe(dest?: any): this {
    this.removeAllListeners('data');
    this.removeAllListeners('end');
    this.removeAllListeners('error');
    return this;
  }

  /**
   * Set encoding for string data.
   */
  setEncoding(encoding: string): this {
    // Store encoding for future reads
    (this as any)._encoding = encoding;
    return this;
  }

  /**
   * Destroy the stream.
   */
  destroy(error?: Error): this {
    if (this._readableState.destroyed) {
      return this;
    }

    this._readableState.destroyed = true;
    this._readableState.buffer = [];
    this._readableState.length = 0;

    if (error) {
      this.emit('error', error);
    }
    this.emit('close');

    return this;
  }

  /**
   * Get the readable state.
   */
  get readableHighWaterMark(): number {
    return this._readableState.highWaterMark;
  }

  /**
   * Get the readable length.
   */
  get readableLength(): number {
    return this._readableState.length;
  }

  /**
   * Check if stream is readable.
   */
  get readable(): boolean {
    return !this._readableState.destroyed && !this._readableState.ended;
  }
}

/**
 * Writable stream implementation.
 */
export class Writable extends Stream {
  protected _writableState: {
    buffer: any[];
    length: number;
    highWaterMark: number;
    ended: boolean;
    writing: boolean;
    destroyed: boolean;
    finished: boolean;
    decodeStrings: boolean;
    defaultEncoding: string;
  };

  constructor(options: any = {}) {
    super();
    this._writableState = {
      buffer: [],
      length: 0,
      highWaterMark: options.highWaterMark || 16384,
      ended: false,
      writing: false,
      destroyed: false,
      finished: false,
      decodeStrings: options.decodeStrings !== false,
      defaultEncoding: options.defaultEncoding || 'utf8',
    };
  }

  /**
   * Write data to the stream.
   */
  write(chunk: any, encoding?: string | Function, callback?: Function): boolean {
    if (typeof encoding === 'function') {
      callback = encoding;
      encoding = undefined;
    }

    if (this._writableState.destroyed) {
      if (callback) {
        callback(new Error('Stream is destroyed'));
      }
      return false;
    }

    if (this._writableState.ended) {
      if (callback) {
        callback(new Error('Write after end'));
      }
      return false;
    }

    // Convert string to buffer if needed
    if (typeof chunk === 'string' && this._writableState.decodeStrings) {
      chunk = new TextEncoder().encode(chunk);
    }

    this._writableState.buffer.push({ chunk, encoding, callback });
    this._writableState.length += chunk.length;

    // Process buffer
    this._processBuffer();

    return this._writableState.length < this._writableState.highWaterMark;
  }

  /**
   * End the stream.
   */
  end(chunk?: any, encoding?: string | Function, callback?: Function): this {
    if (typeof chunk === 'function') {
      callback = chunk;
      chunk = null;
    } else if (typeof encoding === 'function') {
      callback = encoding;
      encoding = undefined;
    }

    if (chunk) {
      this.write(chunk, encoding as string);
    }

    this._writableState.ended = true;

    // Flush remaining buffer
    this._flushBuffer();

    // Emit finish
    this._writableState.finished = true;
    this.emit('finish');

    if (callback) {
      callback();
    }

    return this;
  }

  /**
   * Destroy the stream.
   */
  destroy(error?: Error): this {
    if (this._writableState.destroyed) {
      return this;
    }

    this._writableState.destroyed = true;
    this._writableState.buffer = [];
    this._writableState.length = 0;

    if (error) {
      this.emit('error', error);
    }
    this.emit('close');

    return this;
  }

  /**
   * Process the write buffer.
   */
  private _processBuffer(): void {
    if (this._writableState.writing || this._writableState.buffer.length === 0) {
      return;
    }

    this._writableState.writing = true;

    const item = this._writableState.buffer.shift();
    this._writableState.length -= item.chunk.length;

    try {
      this._write(item.chunk, item.encoding, (error?: Error) => {
        this._writableState.writing = false;

        if (error) {
          this.emit('error', error);
        }

        if (item.callback) {
          item.callback(error);
        }

        // Process next item
        this._processBuffer();
      });
    } catch (error) {
      this._writableState.writing = false;
      this.emit('error', error);
    }
  }

  /**
   * Flush remaining buffer.
   */
  private _flushBuffer(): void {
    while (this._writableState.buffer.length > 0) {
      const item = this._writableState.buffer.shift();
      this._writableState.length -= item.chunk.length;
      if (item.callback) {
        item.callback();
      }
    }
  }

  /**
   * Write implementation (override in subclass).
   */
  _write(chunk: any, encoding: string, callback: (error?: Error) => void): void {
    callback();
  }

  /**
   * Get the writable state.
   */
  get writableHighWaterMark(): number {
    return this._writableState.highWaterMark;
  }

  /**
   * Get the writable length.
   */
  get writableLength(): number {
    return this._writableState.length;
  }

  /**
   * Check if stream is writable.
   */
  get writable(): boolean {
    return !this._writableState.destroyed && !this._writableState.ended;
  }

  /**
   * Check if stream is finished.
   */
  get writableFinished(): boolean {
    return this._writableState.finished;
  }

  /**
   * Check if stream is ended.
   */
  get writableEnded(): boolean {
    return this._writableState.ended;
  }
}

/**
 * Duplex stream (both readable and writable).
 */
export class Duplex extends Readable {
  protected _writableState: Writable['_writableState'];

  constructor(options: any = {}) {
    super(options);
    this._writableState = {
      buffer: [],
      length: 0,
      highWaterMark: options.highWaterMark || 16384,
      ended: false,
      writing: false,
      destroyed: false,
      finished: false,
      decodeStrings: options.decodeStrings !== false,
      defaultEncoding: options.defaultEncoding || 'utf8',
    };
  }

  /**
   * Write data to the stream.
   */
  write(chunk: any, encoding?: string | Function, callback?: Function): boolean {
    if (typeof encoding === 'function') {
      callback = encoding;
      encoding = undefined;
    }

    if (this._writableState.destroyed) {
      if (callback) {
        callback(new Error('Stream is destroyed'));
      }
      return false;
    }

    if (this._writableState.ended) {
      if (callback) {
        callback(new Error('Write after end'));
      }
      return false;
    }

    if (typeof chunk === 'string' && this._writableState.decodeStrings) {
      chunk = new TextEncoder().encode(chunk);
    }

    this._writableState.buffer.push({ chunk, encoding, callback });
    this._writableState.length += chunk.length;

    this._processBuffer();

    return this._writableState.length < this._writableState.highWaterMark;
  }

  /**
   * End the writable side.
   */
  end(chunk?: any, encoding?: string | Function, callback?: Function): this {
    if (typeof chunk === 'function') {
      callback = chunk;
      chunk = null;
    } else if (typeof encoding === 'function') {
      callback = encoding;
      encoding = undefined;
    }

    if (chunk) {
      this.write(chunk, encoding as string);
    }

    this._writableState.ended = true;
    this._flushBuffer();
    this._writableState.finished = true;
    this.emit('finish');

    if (callback) {
      callback();
    }

    return this;
  }

  /**
   * Process the write buffer.
   */
  private _processBuffer(): void {
    if (this._writableState.writing || this._writableState.buffer.length === 0) {
      return;
    }

    this._writableState.writing = true;

    const item = this._writableState.buffer.shift();
    this._writableState.length -= item.chunk.length;

    try {
      this._write(item.chunk, item.encoding, (error?: Error) => {
        this._writableState.writing = false;

        if (error) {
          this.emit('error', error);
        }

        if (item.callback) {
          item.callback(error);
        }

        this._processBuffer();
      });
    } catch (error) {
      this._writableState.writing = false;
      this.emit('error', error);
    }
  }

  /**
   * Flush remaining buffer.
   */
  private _flushBuffer(): void {
    while (this._writableState.buffer.length > 0) {
      const item = this._writableState.buffer.shift();
      this._writableState.length -= item.chunk.length;
      if (item.callback) {
        item.callback();
      }
    }
  }

  /**
   * Write implementation (override in subclass).
   */
  _write(chunk: any, encoding: string, callback: (error?: Error) => void): void {
    callback();
  }
}

/**
 * Transform stream.
 */
export class Transform extends Duplex {
  constructor(options: any = {}) {
    super(options);
  }

  /**
   * Transform implementation (override in subclass).
   */
  _transform(chunk: any, encoding: string, callback: (error?: Error, data?: any) => void): void {
    callback(null, chunk);
  }

  /**
   * Flush implementation (override in subclass).
   */
  _flush(callback: (error?: Error, data?: any) => void): void {
    callback();
  }
}

/**
 * PassThrough stream (does not transform data).
 */
export class PassThrough extends Transform {
  constructor(options: any = {}) {
    super(options);
  }

  _transform(chunk: any, encoding: string, callback: (error?: Error, data?: any) => void): void {
    callback(null, chunk);
  }
}

/**
 * Create a readable stream from an iterable.
 */
export function from(iterable: Iterable<any>, options?: any): Readable {
  const readable = new Readable(options);
  const iterator = iterable[Symbol.iterator]();

  readable._read = function () {
    const { value, done } = iterator.next();
    if (done) {
      readable.push(null);
    } else {
      readable.push(value);
    }
  };

  return readable;
}

/**
 * Create a stream module instance.
 */
export function createStreamModule(): any {
  return {
    Stream,
    Readable,
    Writable,
    Duplex,
    Transform,
    PassThrough,
    from,
    // Additional utilities
    finished: (stream: any, callback: (err?: Error) => void) => {
      stream.on('end', () => callback());
      stream.on('error', (err: Error) => callback(err));
      return () => {
        stream.removeAllListeners('end');
        stream.removeAllListeners('error');
      };
    },
    pipeline: (...args: any[]) => {
      const callback = typeof args[args.length - 1] === 'function' ? args.pop() : null;
      const streams = args;

      for (let i = 0; i < streams.length - 1; i++) {
        streams[i].pipe(streams[i + 1]);
      }

      if (callback) {
        streams[streams.length - 1].on('finish', () => callback());
        streams[streams.length - 1].on('error', (err: Error) => callback(err));
      }

      return streams[streams.length - 1];
    },
    isDisturbed: (stream: any): boolean => {
      return stream.destroyed || stream.readable === false;
    },
    isErrored: (stream: any): boolean => {
      return stream.destroyed && stream._readableState?.error;
    },
    isReadable: (stream: any): boolean => {
      return !stream.destroyed && stream.readable;
    },
    addAbortSignal: (signal: AbortSignal, stream: any): any => {
      signal.addEventListener('abort', () => {
        stream.destroy(new Error('The operation was aborted'));
      });
      return stream;
    },
  };
}
