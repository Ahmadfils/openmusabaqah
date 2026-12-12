import type { CacheEntry, CachedPage, MushafCacheAdapter } from './adapter';

export class MemoryMushafCache implements MushafCacheAdapter {
    private pages = new Map<string, CachedPage>();
    private meta = new Map<string, unknown>();

    async get(key: string): Promise<CachedPage | null> {
        return this.pages.get(key) ?? null;
    }

    async put(record: CachedPage): Promise<void> {
        this.pages.set(record.key, record);
    }

    async delete(key: string): Promise<void> {
        this.pages.delete(key);
    }

    async entries(): Promise<CacheEntry[]> {
        return [...this.pages.values()].map(({ blob: _blob, ...entry }) => entry);
    }

    async setLastAccess(key: string, lastAccess: number): Promise<void> {
        const record = this.pages.get(key);
        if (record) this.pages.set(key, { ...record, lastAccess });
    }

    async getMeta<T>(key: string): Promise<T | null> {
        return (this.meta.get(key) as T | undefined) ?? null;
    }

    async setMeta<T>(key: string, value: T): Promise<void> {
        this.meta.set(key, value);
    }

    async clear(): Promise<void> {
        this.pages.clear();
        this.meta.clear();
    }
}
