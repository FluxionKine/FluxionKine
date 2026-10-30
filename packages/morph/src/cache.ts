/**
 * O(1) least-recently-used cache (M3-01).
 *
 * Built on `Map`'s insertion order: a hit re-inserts the entry, so the first key
 * in iteration order is always the least recently used one. Capacity 64 for the
 * morph plan cache, as the task card requires.
 */

export class LruCache<V> {
  readonly #capacity: number;
  readonly #entries: Map<string, V> = new Map<string, V>();

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError(`LRU capacity must be a positive integer, received ${capacity}`);
    }
    this.#capacity = capacity;
  }

  get size(): number {
    return this.#entries.size;
  }

  get capacity(): number {
    return this.#capacity;
  }

  /** Returns the cached value and marks the key as most recently used. */
  get(key: string): V | undefined {
    const value = this.#entries.get(key);
    if (value === undefined) {
      return undefined;
    }
    this.#entries.delete(key);
    this.#entries.set(key, value);
    return value;
  }

  /** Inserts (or refreshes) a key, evicting the least recently used entry. */
  set(key: string, value: V): void {
    this.#entries.delete(key);
    this.#entries.set(key, value);
    while (this.#entries.size > this.#capacity) {
      const oldest = this.#entries.keys().next();
      if (oldest.done === true) {
        break;
      }
      this.#entries.delete(oldest.value);
    }
  }

  clear(): void {
    this.#entries.clear();
  }
}
