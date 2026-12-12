import type { MushafFormat } from '../types';
import type { CacheEntry, MushafCacheAdapter } from './adapter';
import { IdbMushafCache } from './idb';
import { MemoryMushafCache } from './memory';
import { DEFAULT_CACHE_BUDGET_BYTES, cacheUsage, selectEvictions } from './policy';

export type StorePageInput = {
    key: string;
    page: number;
    edition: string;
    version: string;
    format: MushafFormat;
    blob: Blob;
};

export type ProgressRecord = {
    page: number;
    updatedAt: number;
};

export class MushafCache {
    readonly adapter: MushafCacheAdapter;
    readonly budgetBytes: number;
    private now: () => number;

    constructor(
        adapter: MushafCacheAdapter,
        options: { budgetBytes?: number; now?: () => number } = {},
    ) {
        this.adapter = adapter;
        this.budgetBytes = Math.max(0, options.budgetBytes ?? DEFAULT_CACHE_BUDGET_BYTES);
        this.now = options.now ?? Date.now;
    }

    async get(key: string): Promise<Blob | null> {
        const record = await this.adapter.get(key);
        if (!record) return null;
        await this.adapter.setLastAccess(key, this.now());
        return record.blob;
    }

    async touch(key: string): Promise<void> {
        await this.adapter.setLastAccess(key, this.now());
    }

    async put(input: StorePageInput, options: { pinned?: boolean; protectedKeys?: Iterable<string> } = {}): Promise<void> {
        const record = {
            key: input.key,
            page: input.page,
            edition: input.edition,
            version: input.version,
            format: input.format,
            size: input.blob.size,
            lastAccess: this.now(),
            pinned: options.pinned ?? false,
            blob: input.blob,
        };
        try {
            await this.adapter.put(record);
        } catch {
            await this.evict(options.protectedKeys, 0.6);
            await this.adapter.put(record);
        }
        await this.evict(options.protectedKeys);
    }

    async setPinned(key: string, pinned: boolean): Promise<boolean> {
        const record = await this.adapter.get(key);
        if (!record) return false;
        await this.adapter.put({ ...record, pinned });
        return true;
    }

    async entries(): Promise<CacheEntry[]> {
        return this.adapter.entries();
    }

    async usage(): Promise<{ count: number; bytes: number; pinnedBytes: number }> {
        return cacheUsage(await this.adapter.entries());
    }

    async evict(protectedKeys?: Iterable<string>, targetRatio = 0.8): Promise<string[]> {
        const entries = await this.adapter.entries();
        const keys = selectEvictions(entries, {
            budgetBytes: this.budgetBytes,
            protectedKeys,
            targetRatio,
        });
        for (const key of keys) await this.adapter.delete(key);
        return keys;
    }

    async remove(key: string): Promise<void> {
        await this.adapter.delete(key);
    }

    async clearUnpinned(): Promise<void> {
        const entries = await this.adapter.entries();
        for (const entry of entries) {
            if (!entry.pinned) await this.adapter.delete(entry.key);
        }
    }

    async setProgress(edition: string, page: number): Promise<void> {
        await this.adapter.setMeta<ProgressRecord>(`progress:${edition}`, {
            page,
            updatedAt: this.now(),
        });
    }

    async getProgress(edition: string): Promise<ProgressRecord | null> {
        const record = await this.adapter.getMeta<ProgressRecord>(`progress:${edition}`);
        return record && Number.isInteger(record.page) ? record : null;
    }
}

let shared: MushafCache | null = null;

export function getMushafCache(): MushafCache {
    if (!shared) {
        const adapter =
            typeof indexedDB === 'undefined' ? new MemoryMushafCache() : new IdbMushafCache();
        shared = new MushafCache(adapter);
    }
    return shared;
}
