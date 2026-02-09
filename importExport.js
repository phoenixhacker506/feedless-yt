import {
  getTrades,
  saveTrade,
  updateTrade,
  clearAllData,
  getSettings,
  saveSettings,
  exportScreenshots,
  importScreenshots
} from "./storage.js";

function downloadFile(filename, content, type = "text/plain") {
  const blob = new Blob([content], { type });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function exportCSV() {
  const trades = getTrades();
  const headers = [
    "id","date","time","instrument","side","entry","exit","stopLoss","takeProfit","lotSize",
    "risk","reward","strategy","session","notes","emotion","tradeType","pl","rr"
  ];
  const rows = trades.map((trade) => headers.map((key) => JSON.stringify(trade[key] ?? "")).join(","));
  const csv = [headers.join(","), ...rows].join("\n");
  downloadFile("trades.csv", csv, "text/csv");
}

export function exportJSON() {
  const payload = {
    trades: getTrades(),
    settings: getSettings()
  };
  downloadFile("tradejournal.json", JSON.stringify(payload, null, 2), "application/json");
}

export async function exportFullBackup() {
  const payload = {
    trades: getTrades(),
    settings: getSettings(),
    screenshots: await exportScreenshots()
  };
  downloadFile("tradejournal-full.json", JSON.stringify(payload, null, 2), "application/json");
}

export function importCSV(file, mode) {
  const reader = new FileReader();
  reader.onload = () => {
    const lines = reader.result.split(/\r?\n/).filter(Boolean);
    const headers = lines.shift().split(",").map((header) => header.replace(/"/g, ""));
    const trades = lines.map((line) => {
      const values = line.match(/("(?:[^"]|"")*"|[^,]+)/g) || [];
      const trade = {};
      headers.forEach((header, index) => {
        trade[header] = values[index] ? values[index].replace(/"/g, "") : "";
      });
      trade.pl = Number(trade.pl || 0);
      trade.rr = Number(trade.rr || 0);
      return trade;
    });
    if (mode === "replace") {
      clearAllData();
    }
    trades.forEach((trade) => saveTrade(trade));
    window.dispatchEvent(new Event("data-updated"));
  };
  reader.readAsText(file);
}

export function importJSON(file, mode) {
  const reader = new FileReader();
  reader.onload = async () => {
    const payload = JSON.parse(reader.result);
    if (mode === "replace") {
      clearAllData();
    }
    if (payload.settings) {
      saveSettings(payload.settings);
    }
    if (payload.trades) {
      payload.trades.forEach((trade) => saveTrade(trade));
    }
    if (payload.screenshots) {
      await importScreenshots(payload.screenshots);
    }
    window.dispatchEvent(new Event("data-updated"));
  };
  reader.readAsText(file);
}

if (document.getElementById("export-csv")) {
  document.getElementById("export-csv").addEventListener("click", exportCSV);
  document.getElementById("export-json").addEventListener("click", exportJSON);
  document.getElementById("export-full").addEventListener("click", exportFullBackup);
}

if (document.getElementById("backup-json")) {
  document.getElementById("backup-json").addEventListener("click", exportJSON);
  document.getElementById("backup-csv").addEventListener("click", exportCSV);
  document.getElementById("backup-full").addEventListener("click", exportFullBackup);
}

if (document.getElementById("restore-backup")) {
  document.getElementById("restore-backup").addEventListener("click", () => {
    const file = document.getElementById("restore-file").files[0];
    if (file) {
      importJSON(file, "replace");
    }
  });
}
