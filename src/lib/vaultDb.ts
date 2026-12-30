import {
  classifyVaultKind,
  computeSavingsPercent,
  deduplicateZipFilename,
  sanitizeVaultFilename,
  type VaultEntryRole,
  type VaultRecord,
} from './vaultModel';

const DB_NAME = 'droppress-vault-v1';
const DB_VERSION = 1;
const STORE_NAME = 'files';

export interface SaveVaultFileInput {
  file: Blob;
  name: string;
  mimeType?: string;
  role: VaultEntryRole;
  toolUsed: string;
  originalSize?: number;
  pairedOriginalId?: string;
  pairedId?: string;
  width?: number;
  height?: number;
  duration?: number;
  pageCount?: number;
}

// Memory fallback if IndexedDB is blocked in a strict private frame
let memoryFallback: VaultRecord[] = [];

function createVaultId(): string {
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
          store.createIndex('role', 'role', { unique: false });
          store.createIndex('kind', 'kind', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listVaultEntries(): Promise<VaultRecord[]> {
  const db = await openVaultDb();
  if (!db) {
    return [...memoryFallback].sort((a, b) => b.createdAt - a.createdAt);
  }

  return await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as VaultRecord[]) : [];
        resolve(rows.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function saveVaultFile(input: SaveVaultFileInput): Promise<VaultRecord> {
  const now = Date.now();
  const safeName = sanitizeVaultFilename(input.name, 'file');
  const mimeType = input.mimeType || input.file.type || 'application/octet-stream';
  const size = input.file.size;
  const record: VaultRecord = {
    id: createVaultId(),
    name: safeName,
    mimeType,
    size,
    originalSize: input.originalSize,
    percentSaved:
      input.role === 'enhanced' ? computeSavingsPercent(input.originalSize, size) : undefined,
    role: input.role,
    kind: classifyVaultKind(mimeType, safeName),
    toolUsed: input.toolUsed,
    pairedOriginalId: input.pairedId ?? input.pairedOriginalId,
    createdAt: now,
    updatedAt: now,
    width: input.width,
    height: input.height,
    duration: input.duration,
    pageCount: input.pageCount,
    blob: input.file,
  };

  const db = await openVaultDb();
  if (!db) {
    memoryFallback = [record, ...memoryFallback];
    return record;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });

  return record;
}

export async function renameVaultEntry(id: string, nextName: string): Promise<VaultRecord | null> {
  const cleanName = sanitizeVaultFilename(nextName, '');
  if (!cleanName) return null;

  const db = await openVaultDb();
  if (!db) {
    let updated: VaultRecord | null = null;
    memoryFallback = memoryFallback.map((r) => {
      if (r.id !== id) return r;
      updated = { ...r, name: cleanName, updatedAt: Date.now() };
      return updated;
    });
    return updated;
  }

  return await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as VaultRecord | undefined;
        if (!existing) {
          resolve(null);
          return;
        }
        const updated: VaultRecord = {
          ...existing,
          name: cleanName,
          updatedAt: Date.now(),
        };
        store.put(updated);
        tx.oncomplete = () => {
          db.close();
          resolve(updated);
        };
      };
      getReq.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function batchRenameVaultEntries(
  updates: readonly { id: string; nextName: string }[]
): Promise<VaultRecord[]> {
  if (updates.length === 0) return [];
  const cleanMap = new Map<string, string>();
  for (const item of updates) {
    const clean = sanitizeVaultFilename(item.nextName, '');
    if (clean) cleanMap.set(item.id, clean);
  }
  if (cleanMap.size === 0) return [];

  const now = Date.now();
  const db = await openVaultDb();
  if (!db) {
    const renamed: VaultRecord[] = [];
    memoryFallback = memoryFallback.map((r) => {
      const nextName = cleanMap.get(r.id);
      if (!nextName) return r;
      const updated = { ...r, name: nextName, updatedAt: now };
      renamed.push(updated);
      return updated;
    });
    return renamed;
  }

  return await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const renamed: VaultRecord[] = [];

      for (const [id, cleanName] of cleanMap.entries()) {
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const existing = getReq.result as VaultRecord | undefined;
          if (!existing) return;
          const updated: VaultRecord = {
            ...existing,
            name: cleanName,
            updatedAt: now,
          };
          renamed.push(updated);
          store.put(updated);
        };
      }

      tx.oncomplete = () => {
        db.close();
        resolve(renamed);
      };
      tx.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function deleteVaultEntry(id: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    memoryFallback = memoryFallback.filter((r) => r.id !== id);
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearVault(): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    memoryFallback = [];
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function exportVaultAsZip(
  entries: readonly VaultRecord[]
): Promise<{ url: string; filename: string; size: number }> {
  if (entries.length === 0) {
    throw new Error('No files in vault to archive.');
  }
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const used = new Set<string>();
  for (const entry of entries) {
    const uniqueName = deduplicateZipFilename(entry.name, used);
    zip.file(uniqueName, entry.blob);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const stamp = new Date().toISOString().slice(0, 10);
  return {
    url: URL.createObjectURL(blob),
    filename: `droppress-vault-${stamp}-${entries.length}-files.zip`,
    size: blob.size,
  };
}
