import { describe, expect, test, vi } from 'vitest';

import { EventEmitter } from './event-emitter';

interface TestEvents {
  nested: [];
  update: [value: string];
}

describe('EventEmitter', () => {
  test('calls listeners synchronously in registration order', () => {
    const emitter = new EventEmitter<TestEvents>();
    const calls: string[] = [];

    emitter.on('update', (value) => calls.push(`first: ${value}`));
    emitter.on('update', (value) => calls.push(`second: ${value}`));

    emitter.emit('update', 'value');

    expect(calls).toEqual(['first: value', 'second: value']);
  });

  test('calls listeners with their registered context', () => {
    const emitter = new EventEmitter<TestEvents>();
    const context = { values: [] as string[] };

    function listener(this: typeof context, value: string) {
      this.values.push(value);
    }

    emitter.on('update', listener, context);
    emitter.emit('update', 'first');

    emitter.once('update', listener, context);
    emitter.emit('update', 'second');
    emitter.emit('update', 'third');

    expect(context.values).toEqual(['first', 'second', 'second', 'third']);
  });

  test('keeps duplicate registrations and removes all matching callbacks', () => {
    const emitter = new EventEmitter<TestEvents>();
    const listener = vi.fn();

    emitter.on('update', listener);
    emitter.on('update', listener);
    emitter.emit('update', 'first');

    expect(listener).toHaveBeenCalledTimes(2);

    emitter.off('update', listener);
    emitter.emit('update', 'second');

    expect(listener).toHaveBeenCalledTimes(2);
  });

  test('keeps duplicate once registrations', () => {
    const emitter = new EventEmitter<TestEvents>();
    const listener = vi.fn();

    emitter.once('update', listener);
    emitter.once('update', listener);
    emitter.emit('update', 'first');
    emitter.emit('update', 'second');

    expect(listener).toHaveBeenCalledTimes(2);
  });

  test('removes once registrations by their original callback', () => {
    const emitter = new EventEmitter<TestEvents>();
    const listener = vi.fn();

    emitter.once('update', listener);
    emitter.once('update', listener);
    emitter.off('update', listener);
    emitter.emit('update', 'value');

    expect(listener).not.toHaveBeenCalled();
  });

  test('removes one callback without removing the other listeners', () => {
    const emitter = new EventEmitter<TestEvents>();
    const removed = vi.fn();
    const retained = vi.fn();

    emitter.on('update', removed);
    emitter.on('update', retained);
    emitter.off('update', removed);
    emitter.emit('update', 'value');

    expect(removed).not.toHaveBeenCalled();
    expect(retained).toHaveBeenCalledWith('value');

    emitter.off('update');
    emitter.emit('update', 'ignored');

    expect(retained).toHaveBeenCalledOnce();
  });

  test('finishes the listener snapshot after all live listeners are removed', () => {
    const emitter = new EventEmitter<TestEvents>();
    const once = vi.fn();

    emitter.on('nested', () => emitter.off('nested'));
    emitter.once('nested', once);
    emitter.emit('nested');

    expect(once).toHaveBeenCalledOnce();
  });

  test('finishes a removed once listener when other live listeners remain', () => {
    const emitter = new EventEmitter<TestEvents>();
    const once = vi.fn();

    emitter.on('nested', () => emitter.off('nested', once));
    emitter.once('nested', once);
    emitter.on('nested', vi.fn());
    emitter.emit('nested');

    expect(once).toHaveBeenCalledOnce();
  });

  test('removes a once listener before a reentrant emit', () => {
    const emitter = new EventEmitter<TestEvents>();
    const listener = vi.fn(() => emitter.emit('nested'));

    emitter.once('nested', listener);
    emitter.emit('nested');

    expect(listener).toHaveBeenCalledOnce();
  });

  test('removes a once listener when its callback throws', () => {
    const emitter = new EventEmitter<TestEvents>();
    const listener = vi.fn(() => {
      throw new Error('failed');
    });

    emitter.once('nested', listener);

    expect(() => emitter.emit('nested')).toThrow('failed');
    expect(() => emitter.emit('nested')).not.toThrow();
    expect(listener).toHaveBeenCalledOnce();
  });
});
