type EventMapShape<E> = {
  [K in keyof E]: unknown[];
};
type AnyListener = (...args: any[]) => void;

interface Listener {
  callback: AnyListener;
  context: unknown;
  once: boolean;
}

export class EventEmitter<E extends EventMapShape<E>> {
  #events: Map<keyof E, Listener[]> = new Map();

  /**
   * Registers a listener with an optional invocation context. Duplicate registrations are kept,
   * and listeners run synchronously in registration order.
   */
  on<T extends keyof E>(event: T, callback: (...args: E[T]) => void): this;
  on<T extends keyof E, C>(event: T, callback: (this: C, ...args: E[T]) => void, context: C): this;
  on<T extends keyof E, C>(
    event: T,
    callback: (this: C, ...args: E[T]) => void,
    context?: C,
  ): this {
    return this.#add(event, callback, context, false);
  }

  /** Registers a listener that is removed before its first call. */
  once<T extends keyof E>(event: T, callback: (...args: E[T]) => void): this;
  once<T extends keyof E, C>(
    event: T,
    callback: (this: C, ...args: E[T]) => void,
    context: C,
  ): this;
  once<T extends keyof E, C>(
    event: T,
    callback: (this: C, ...args: E[T]) => void,
    context?: C,
  ): this {
    return this.#add(event, callback, context, true);
  }

  /** Calls the current listeners synchronously. */
  emit<T extends keyof E>(event: T, ...args: E[T]): void {
    const listeners = this.#events.get(event);

    if (!listeners) return;

    // Take a snapshot so listeners can safely add or remove listeners during emission.
    [...listeners].forEach((listener) => {
      if (listener.once) {
        this.#remove(event, listener);
      }

      listener.callback.apply(listener.context, args);
    });
  }

  /** Removes one listener, or every listener for the event when no callback is given. */
  off<T extends keyof E>(event: T, callback?: (...args: E[T]) => void): this {
    if (!callback) {
      this.#events.delete(event);
      return this;
    }

    const listeners = this.#events.get(event)?.filter((listener) => listener.callback !== callback);

    if (listeners?.length) {
      this.#events.set(event, listeners);
    } else {
      this.#events.delete(event);
    }

    return this;
  }

  #add<T extends keyof E, C>(
    event: T,
    callback: (this: C, ...args: E[T]) => void,
    context: C | undefined,
    once: boolean,
  ): this {
    let listeners = this.#events.get(event);

    if (!listeners) {
      listeners = [];
      this.#events.set(event, listeners);
    }

    listeners.push({ callback, context, once });

    return this;
  }

  #remove<T extends keyof E>(event: T, listener: Listener): void {
    const listeners = this.#events.get(event);

    if (!listeners) return;

    const index = listeners.indexOf(listener);

    if (index !== -1) {
      listeners.splice(index, 1);
    }

    if (listeners.length === 0) {
      this.#events.delete(event);
    }
  }
}
