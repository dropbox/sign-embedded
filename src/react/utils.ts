import { eventTypes, type EventMap } from '../index';
import type { DropboxSignEventHandlers } from './types';

export const handlerName = <K extends keyof EventMap>(event: K) =>
  `on${event[0]!.toUpperCase()}${event.slice(1)}` as `on${Capitalize<K>}`;

export const withoutHandlers = <T extends DropboxSignEventHandlers>(options: T) => {
  const result: DropboxSignEventHandlers = { ...options };
  for (const event of Object.values(eventTypes)) {
    delete result[handlerName(event)];
  }
  return result as Omit<T, keyof DropboxSignEventHandlers>;
};

// Callers commonly pass whiteLabeling as a fresh object literal on each render.
export const sameOption = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  return Object.keys({ ...left, ...right }).every((key) => Object.is(left[key], right[key]));
};
