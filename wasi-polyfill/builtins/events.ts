/**
 * Built-in events module implementation.
 *
 * Provides a minimal EventEmitter implementation for the browser.
 */

type Listener = (...args: any[]) => void;

/**
 * EventEmitter class that emulates Node.js's EventEmitter.
 */
export class EventEmitter {
  private _events: Map<string, Listener[]> = new Map();
  private _maxListeners: number = 10;

  /**
   * Add a listener for an event.
   */
  on(event: string, listener: Listener): this {
    return this.addListener(event, listener);
  }

  /**
   * Add a listener for an event.
   */
  addListener(event: string, listener: Listener): this {
    if (!this._events.has(event)) {
      this._events.set(event, []);
    }

    const listeners = this._events.get(event)!;
    listeners.push(listener);

    // Warn if too many listeners
    if (listeners.length > this._maxListeners) {
      console.warn(
        `MaxListenersExceededWarning: Possible EventEmitter memory leak detected. ` +
        `${listeners.length} ${event} listeners added. Use emitter.setMaxListeners() to increase limit.`
      );
    }

    return this;
  }

  /**
   * Add a one-time listener for an event.
   */
  once(event: string, listener: Listener): this {
    const onceListener = (...args: any[]) => {
      this.removeListener(event, onceListener);
      listener(...args);
    };
    onceListener._original = listener;
    return this.on(event, onceListener);
  }

  /**
   * Remove a listener for an event.
   */
  removeListener(event: string, listener: Listener): this {
    const listeners = this._events.get(event);
    if (!listeners) return this;

    const index = listeners.findIndex(
      (l) => l === listener || (l as any)._original === listener
    );
    if (index !== -1) {
      listeners.splice(index, 1);
      if (listeners.length === 0) {
        this._events.delete(event);
      }
    }

    return this;
  }

  /**
   * Remove all listeners, optionally for a specific event.
   */
  removeAllListeners(event?: string): this {
    if (event) {
      this._events.delete(event);
    } else {
      this._events.clear();
    }
    return this;
  }

  /**
   * Emit an event with arguments.
   */
  emit(event: string, ...args: any[]): boolean {
    const listeners = this._events.get(event);
    if (!listeners || listeners.length === 0) {
      return false;
    }

    for (const listener of [...listeners]) {
      listener(...args);
    }

    return true;
  }

  /**
   * Get listeners for an event.
   */
  listeners(event: string): Listener[] {
    return this._events.get(event) || [];
  }

  /**
   * Get the number of listeners for an event.
   */
  listenerCount(event: string): number {
    return (this._events.get(event) || []).length;
  }

  /**
   * Set the maximum number of listeners per event.
   */
  setMaxListeners(n: number): this {
    this._maxListeners = n;
    return this;
  }

  /**
   * Get the maximum number of listeners per event.
   */
  getMaxListeners(): number {
    return this._maxListeners;
  }

  /**
   * Get event names that have listeners.
   */
  eventNames(): string[] {
    return Array.from(this._events.keys());
  }

  /**
   * Prepend a listener to the beginning of the listeners array.
   */
  prependListener(event: string, listener: Listener): this {
    if (!this._events.has(event)) {
      this._events.set(event, []);
    }
    this._events.get(event)!.unshift(listener);
    return this;
  }

  /**
   * Prepend a one-time listener to the beginning of the listeners array.
   */
  prependOnceListener(event: string, listener: Listener): this {
    const onceListener = (...args: any[]) => {
      this.removeListener(event, onceListener);
      listener(...args);
    };
    onceListener._original = listener;
    return this.prependListener(event, onceListener);
  }

  /**
   * Alias for removeListener.
   */
  off(event: string, listener: Listener): this {
    return this.removeListener(event, listener);
  }

  /**
   * Add a listener for an event (alias for on).
   */
  addEventListener(event: string, listener: Listener): this {
    return this.on(event, listener);
  }

  /**
   * Remove a listener for an event.
   */
  removeEventListener(event: string, listener: Listener): this {
    return this.removeListener(event, listener);
  }
}

/**
 * Create an events module instance.
 */
export function createEventsModule(): { EventEmitter: typeof EventEmitter } {
  return { EventEmitter };
}
