import { MODEL_CONFIG } from '../constants';
import { ModelLoadError } from '../errors';
import { logger } from '../logger';
import type { CachedModelRecord, ModelLoadProgress } from '../types';

type ProgressCallback = (progress: ModelLoadProgress) => void;

export class ModelCacheService {
  private db: IDBDatabase | null = null;

  async getModel(onProgress?: ProgressCallback): Promise<ArrayBuffer> {
    const cached = await this.loadFromCache();
    if (cached && cached.version === MODEL_CONFIG.version) {
      logger.info('Model loaded from IndexedDB cache', 'ModelCache');
      onProgress?.({
        phase: 'cache',
        loaded: cached.size,
        total: cached.size,
        message: 'Loaded model from cache',
      });
      return cached.data;
    }

    if (cached && cached.version !== MODEL_CONFIG.version) {
      logger.info('Cache version mismatch, invalidating', 'ModelCache');
      await this.invalidateCache();
    }

    return this.downloadAndCache(onProgress);
  }

  async invalidateCache(): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MODEL_CONFIG.storeName, 'readwrite');
      const store = tx.objectStore(MODEL_CONFIG.storeName);
      const request = store.delete(MODEL_CONFIG.cacheKey);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    logger.info('Model cache invalidated', 'ModelCache');
  }

  async hasValidCache(): Promise<boolean> {
    const cached = await this.loadFromCache();
    return cached !== null && cached.version === MODEL_CONFIG.version;
  }

  private async downloadAndCache(onProgress?: ProgressCallback): Promise<ArrayBuffer> {
    logger.info(`Downloading model from ${MODEL_CONFIG.url}`, 'ModelCache');
    onProgress?.({
      phase: 'download',
      loaded: 0,
      total: 0,
      message: 'Downloading AI model…',
    });

    const response = await fetch(MODEL_CONFIG.url);
    if (!response.ok) {
      throw new ModelLoadError(`Failed to download model: HTTP ${response.status}`);
    }

    const contentLength = Number(response.headers.get('content-length') ?? 0);
    const reader = response.body?.getReader();
    if (!reader) {
      const buffer = await response.arrayBuffer();
      await this.saveToCache(buffer);
      onProgress?.({
        phase: 'download',
        loaded: buffer.byteLength,
        total: buffer.byteLength,
        message: 'Model downloaded',
      });
      return buffer;
    }

    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      onProgress?.({
        phase: 'download',
        loaded,
        total: contentLength || loaded,
        message: 'Downloading AI model…',
      });
    }

    const buffer = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const arrayBuffer = buffer.buffer;
    await this.saveToCache(arrayBuffer);
    logger.info(`Model cached (${loaded} bytes)`, 'ModelCache');
    return arrayBuffer;
  }

  private async loadFromCache(): Promise<CachedModelRecord | null> {
    try {
      const db = await this.openDb();
      return await new Promise<CachedModelRecord | null>((resolve, reject) => {
        const tx = db.transaction(MODEL_CONFIG.storeName, 'readonly');
        const store = tx.objectStore(MODEL_CONFIG.storeName);
        const request = store.get(MODEL_CONFIG.cacheKey);
        request.onsuccess = () => {
          resolve((request.result as CachedModelRecord | undefined) ?? null);
        };
        request.onerror = () => reject(request.error);
      });
    } catch (error) {
      logger.warn('Failed to read model cache', 'ModelCache', error);
      return null;
    }
  }

  private async saveToCache(data: ArrayBuffer): Promise<void> {
    const db = await this.openDb();
    const record: CachedModelRecord = {
      version: MODEL_CONFIG.version,
      data,
      cachedAt: Date.now(),
      size: data.byteLength,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MODEL_CONFIG.storeName, 'readwrite');
      const store = tx.objectStore(MODEL_CONFIG.storeName);
      const request = store.put(record, MODEL_CONFIG.cacheKey);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.db) return Promise.resolve(this.db);

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(MODEL_CONFIG.dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(MODEL_CONFIG.storeName)) {
          db.createObjectStore(MODEL_CONFIG.storeName);
        }
      };
      request.onsuccess = () => {
        this.db = request.result;
        resolve(this.db);
      };
      request.onerror = () => reject(request.error);
    });
  }
}

export const modelCacheService = new ModelCacheService();
