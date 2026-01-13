type CacheValue<T> = {
  expiresAt: number;
  value: T;
};

export class InMemoryCache<T> {
  private store = new Map<string, CacheValue<T>>();

  constructor(private ttlMs: number) {}

  get(key: string): T | null {
    const item = this.store.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return item.value;
  }

  set(key: string, value: T) {
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  clear() {
    this.store.clear();
  }
}
