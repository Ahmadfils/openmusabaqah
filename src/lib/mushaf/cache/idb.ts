import type { CacheEntry, CachedPage, MushafCacheAdapter } from './adapter';

const DB_NAME = 'openmusabaqah-mushaf';
const DB_VERSION = 1;
const PAGES = 'pages';
const META = 'meta';

function request<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
    });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });
}

export class IdbMushafCache implements MushafCacheAdapter {
    private dbPromise: Promise<IDBDatabase> | null = null;

    private db(): Promise<IDBDatabase> {
        if (typeof indexedDB === 'undefined') {
            return Promise.reject(new Error('IndexedDB is not available'));
        }
        if (!this.dbPromise) {
            this.dbPromise = new Promise((resolve, reject) => {
                const open = indexedDB.open(DB_NAME, DB_VERSION);
                open.onupgradeneeded = () => {
                    const db = open.result;
                    if (!db.objectStoreNames.contains(PAGES)) {
                        const store = db.createObjectStore(PAGES, { keyPath: 'key' });
                        store.createIndex('lastAccess', 'lastAccess');
                    }
                    if (!db.objectStoreNames.contains(META)) {
                        db.createObjectStore(META, { keyPath: 'key' });
                    }
                };
                open.onsuccess = () => resolve(open.result);
                open.onerror = () => reject(open.error ?? new Error('Unable to open IndexedDB'));
            });
        }
        return this.dbPromise;
    }

    async get(key: string): Promise<CachedPage | null> {
        const db = await this.db();
        const tx = db.transaction(PAGES, 'readonly');
        const result = await request<CachedPage | undefined>(tx.objectStore(PAGES).get(key));
        return result ?? null;
    }

    async put(record: CachedPage): Promise<void> {
        const db = await this.db();
        const tx = db.transaction(PAGES, 'readwrite');
        tx.objectStore(PAGES).put(record);
        await transactionDone(tx);
    }

    async delete(key: string): Promise<void> {
        const db = await this.db();
        const tx = db.transaction(PAGES, 'readwrite');
        tx.objectStore(PAGES).delete(key);
        await transactionDone(tx);
    }

    async entries(): Promise<CacheEntry[]> {
        const db = await this.db();
        const tx = db.transaction(PAGES, 'readonly');
        const all = await request<CachedPage[]>(tx.objectStore(PAGES).getAll());
        return all.map(({ blob: _blob, ...entry }) => entry);
    }

    async setLastAccess(key: string, lastAccess: number): Promise<void> {
        const db = await this.db();
        const tx = db.transaction(PAGES, 'readwrite');
        const store = tx.objectStore(PAGES);
        const record = await request<CachedPage | undefined>(store.get(key));
        if (record) store.put({ ...record, lastAccess });
        await transactionDone(tx);
    }

    async getMeta<T>(key: string): Promise<T | null> {
        const db = await this.db();
        const tx = db.transaction(META, 'readonly');
        const record = await request<{ key: string; value: T } | undefined>(tx.objectStore(META).get(key));
        return record?.value ?? null;
    }

    async setMeta<T>(key: string, value: T): Promise<void> {
        const db = await this.db();
        const tx = db.transaction(META, 'readwrite');
        tx.objectStore(META).put({ key, value });
        await transactionDone(tx);
    }

    async clear(): Promise<void> {
        const db = await this.db();
        const tx = db.transaction([PAGES, META], 'readwrite');
        tx.objectStore(PAGES).clear();
        tx.objectStore(META).clear();
        await transactionDone(tx);
    }
}
