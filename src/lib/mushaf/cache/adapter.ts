import type { MushafFormat } from '../types';

export type CachedPage = {
    key: string;
    page: number;
    edition: string;
    version: string;
    format: MushafFormat;
    size: number;
    lastAccess: number;
    pinned: boolean;
    blob: Blob;
};

export type CacheEntry = Omit<CachedPage, 'blob'>;

export interface MushafCacheAdapter {
    get(key: string): Promise<CachedPage | null>;
    put(record: CachedPage): Promise<void>;
    delete(key: string): Promise<void>;
    entries(): Promise<CacheEntry[]>;
    setLastAccess(key: string, lastAccess: number): Promise<void>;
    getMeta<T>(key: string): Promise<T | null>;
    setMeta<T>(key: string, value: T): Promise<void>;
    clear(): Promise<void>;
}
