"use client";

export interface OfflineGpsPoint {
  id: string;
  bus_code: number;
  driver_phone: string | null;
  route_name: string | null;
  is_trip_start: boolean;
  lat: number;
  lng: number;
  speed_kmh: number;
  heading: number | null;
  accuracy_m: number | null;
  recorded_at: string;
}

const DB_NAME = "smartbus360_gps";
const STORE_NAME = "gps_queue";
const LS_FALLBACK_KEY = "smartbus360_offline_gps_queue";
const MAX_QUEUED_POINTS = 500;

function openGpsDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLocalStorageQueue(): OfflineGpsPoint[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineGpsPoint[]) : [];
  } catch {
    return [];
  }
}

function writeLocalStorageQueue(items: OfflineGpsPoint[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      LS_FALLBACK_KEY,
      JSON.stringify(items.slice(-MAX_QUEUED_POINTS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function enqueueOfflineGpsPoint(
  point: Omit<OfflineGpsPoint, "id">
): Promise<number> {
  const entry: OfflineGpsPoint = {
    ...point,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  };

  const db = await openGpsDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        store.put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      const all = await getQueuedGpsPoints();
      db.close();
      return all.length;
    } catch {
      db.close();
    }
  }

  const next = [...readLocalStorageQueue(), entry].slice(-MAX_QUEUED_POINTS);
  writeLocalStorageQueue(next);
  return next.length;
}

export async function getQueuedGpsPoints(): Promise<OfflineGpsPoint[]> {
  const db = await openGpsDb();
  if (db) {
    try {
      const rows = await new Promise<OfflineGpsPoint[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as OfflineGpsPoint[]) || []);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return rows.sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
    } catch {
      db.close();
    }
  }
  return readLocalStorageQueue().sort((a, b) =>
    a.recorded_at.localeCompare(b.recorded_at)
  );
}

export async function removeQueuedGpsPoints(ids: string[]): Promise<number> {
  if (ids.length === 0) {
    const remaining = await getQueuedGpsPoints();
    return remaining.length;
  }

  const idSet = new Set(ids);
  const db = await openGpsDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        for (const id of ids) {
          store.delete(id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      const remaining = await getQueuedGpsPoints();
      return remaining.length;
    } catch {
      db.close();
    }
  }

  const next = readLocalStorageQueue().filter((item) => !idSet.has(item.id));
  writeLocalStorageQueue(next);
  return next.length;
}
