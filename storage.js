const STORAGE_KEYS = {
  trades: "tz_trades",
  settings: "tz_settings"
};

const DB_NAME = "tradeJournalDB";
const DB_VERSION = 1;
const STORE_SCREENSHOTS = "screenshots";

const defaultSettings = {
  currency: "USD",
  defaultRisk: 1,
  defaultLot: 0.1,
  theme: "dark"
};

function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SCREENSHOTS)) {
        const store = db.createObjectStore(STORE_SCREENSHOTS, { keyPath: "id" });
        store.createIndex("tradeId", "tradeId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function getTrades() {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.trades) || "[]");
}

export function saveTrade(trade) {
  const trades = getTrades();
  const newTrade = {
    ...trade,
    id: trade.id || crypto.randomUUID(),
    createdAt: trade.createdAt || new Date().toISOString()
  };
  trades.push(newTrade);
  localStorage.setItem(STORAGE_KEYS.trades, JSON.stringify(trades));
  return newTrade;
}

export function updateTrade(id, updates) {
  const trades = getTrades();
  const updated = trades.map((trade) => (trade.id === id ? { ...trade, ...updates } : trade));
  localStorage.setItem(STORAGE_KEYS.trades, JSON.stringify(updated));
}

export function deleteTrade(id) {
  const trades = getTrades().filter((trade) => trade.id !== id);
  localStorage.setItem(STORAGE_KEYS.trades, JSON.stringify(trades));
}

export function getSettings() {
  return { ...defaultSettings, ...(JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || "{}")) };
}

export function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
}

export async function saveScreenshot(tradeId, file) {
  const db = await initDB();
  const id = crypto.randomUUID();
  const record = { id, tradeId, name: file.name, blob: file };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SCREENSHOTS, "readwrite");
    tx.objectStore(STORE_SCREENSHOTS).add(record);
    tx.oncomplete = () => resolve(id);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getScreenshots(tradeId) {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SCREENSHOTS, "readonly");
    const index = tx.objectStore(STORE_SCREENSHOTS).index("tradeId");
    const request = index.getAll(tradeId);
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function deleteScreenshot(id) {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SCREENSHOTS, "readwrite");
    tx.objectStore(STORE_SCREENSHOTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function exportScreenshots() {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SCREENSHOTS, "readonly");
    const request = tx.objectStore(STORE_SCREENSHOTS).getAll();
    request.onsuccess = async () => {
      const records = request.result || [];
      const serialized = await Promise.all(records.map(async (record) => ({
        ...record,
        blob: await blobToDataUrl(record.blob)
      })));
      resolve(serialized);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function importScreenshots(records) {
  const db = await initDB();
  const tx = db.transaction(STORE_SCREENSHOTS, "readwrite");
  const store = tx.objectStore(STORE_SCREENSHOTS);
  records.forEach((record) => {
    store.put({ ...record, blob: dataUrlToBlob(record.blob) });
  });
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl) {
  const parts = dataUrl.split(",");
  const mime = parts[0].match(/:(.*?);/)[1];
  const binary = atob(parts[1]);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    array[i] = binary.charCodeAt(i);
  }
  return new Blob([array], { type: mime });
}

export function clearAllData() {
  localStorage.removeItem(STORAGE_KEYS.trades);
  localStorage.removeItem(STORAGE_KEYS.settings);
}
