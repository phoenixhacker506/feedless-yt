import {
  getTrades,
  saveTrade,
  updateTrade,
  deleteTrade,
  getSettings,
  saveSettings,
  saveScreenshot,
  getScreenshots,
  deleteScreenshot
} from "./storage.js";

import {
  exportCSV,
  exportJSON,
  exportFullBackup,
  importCSV,
  importJSON
} from "./importExport.js";

const toastContainer = document.getElementById("toast-container");

function showToast(message) {
  if (!toastContainer) return;
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function toggleModal(modal, open) {
  if (!modal) return;
  modal.classList.toggle("open", open);
}

function closeModals() {
  document.querySelectorAll(".modal.open").forEach((modal) => modal.classList.remove("open"));
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value || 0);
}

function calculatePL(entry, exit, side, lotSize) {
  const diff = side === "Buy" ? exit - entry : entry - exit;
  return diff * lotSize * 100;
}

function calculateRR(entry, stop, exit, side) {
  const risk = side === "Buy" ? entry - stop : stop - entry;
  const reward = side === "Buy" ? exit - entry : entry - exit;
  return risk !== 0 ? reward / risk : 0;
}

function refreshHero() {
  const trades = getTrades();
  const totalPL = trades.reduce((sum, trade) => sum + Number(trade.pl || 0), 0);
  const wins = trades.filter((trade) => trade.pl > 0).length;
  const winRate = trades.length ? Math.round((wins / trades.length) * 100) : 0;
  const profitFactor = (() => {
    const grossWin = trades.filter((t) => t.pl > 0).reduce((sum, t) => sum + t.pl, 0);
    const grossLoss = trades.filter((t) => t.pl < 0).reduce((sum, t) => sum + Math.abs(t.pl), 0);
    return grossLoss ? (grossWin / grossLoss) : 0;
  })();

  if (document.getElementById("hero-pl")) {
    document.getElementById("hero-pl").textContent = formatCurrency(totalPL);
    document.getElementById("hero-winrate").textContent = `${winRate}%`;
    document.getElementById("hero-trades").textContent = trades.length;
    document.getElementById("hero-pf").textContent = profitFactor.toFixed(2);
  }
}

function refreshKPIs() {
  if (document.body.dataset.page !== "dashboard") return;
  const trades = getTrades();
  const totalPL = trades.reduce((sum, trade) => sum + Number(trade.pl || 0), 0);
  const wins = trades.filter((trade) => trade.pl > 0).length;
  const winRate = trades.length ? Math.round((wins / trades.length) * 100) : 0;
  const avgRR = trades.reduce((sum, trade) => sum + Number(trade.rr || 0), 0) / (trades.length || 1);
  const grossWin = trades.filter((t) => t.pl > 0).reduce((sum, t) => sum + t.pl, 0);
  const grossLoss = trades.filter((t) => t.pl < 0).reduce((sum, t) => sum + Math.abs(t.pl), 0);
  const profitFactor = grossLoss ? grossWin / grossLoss : 0;
  const expectancy = trades.length ? totalPL / trades.length : 0;

  const pairGroups = trades.reduce((acc, trade) => {
    acc[trade.instrument] = (acc[trade.instrument] || 0) + trade.pl;
    return acc;
  }, {});
  const bestPair = Object.entries(pairGroups).sort((a, b) => b[1] - a[1])[0];

  const strategyGroups = trades.reduce((acc, trade) => {
    const key = trade.strategy || "-";
    acc[key] = acc[key] || { wins: 0, total: 0 };
    acc[key].total += 1;
    if (trade.pl > 0) acc[key].wins += 1;
    return acc;
  }, {});
  const bestStrategy = Object.entries(strategyGroups).sort((a, b) => (b[1].wins / b[1].total) - (a[1].wins / a[1].total))[0];

  document.getElementById("kpi-pl").textContent = formatCurrency(totalPL);
  document.getElementById("kpi-win").textContent = `${winRate}%`;
  document.getElementById("kpi-trades").textContent = trades.length;
  document.getElementById("kpi-rr").textContent = avgRR.toFixed(2);
  document.getElementById("kpi-pf").textContent = profitFactor.toFixed(2);
  document.getElementById("kpi-exp").textContent = formatCurrency(expectancy);
  document.getElementById("kpi-best-pair").textContent = bestPair ? bestPair[0] : "-";
  document.getElementById("kpi-best-strategy").textContent = bestStrategy ? bestStrategy[0] : "-";
}

function setupSidebar() {
  const toggle = document.getElementById("sidebar-toggle");
  const sidebar = document.getElementById("sidebar");
  if (toggle && sidebar) {
    toggle.addEventListener("click", () => sidebar.classList.toggle("open"));
  }
  const quickAdd = document.getElementById("add-trade-shortcut");
  if (quickAdd && document.body.dataset.page !== "trades") {
    quickAdd.addEventListener("click", () => {
      window.location.href = "trades.html#new";
    });
  }
}

function setupModalControls() {
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModals());
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModals();
  });
}

function renderTable() {
  const table = document.getElementById("trade-table");
  if (!table) return;
  const state = window.tradeState;
  const start = (state.page - 1) * state.pageSize;
  const slice = state.filteredTrades.slice(start, start + state.pageSize);
  table.innerHTML = slice.map((trade) => `
    <tr>
      <td>${trade.date}</td>
      <td>${trade.instrument}</td>
      <td>${trade.side}</td>
      <td>${trade.entry}</td>
      <td>${trade.exit}</td>
      <td><span class="trade-pill ${trade.pl > 0 ? "win" : "loss"}">${formatCurrency(trade.pl)}</span></td>
      <td>${Number(trade.rr || 0).toFixed(2)}</td>
      <td>${trade.strategy || "-"}</td>
      <td>
        <div class="action-buttons">
          <button class="btn ghost" data-action="view" data-id="${trade.id}">View</button>
          <button class="btn ghost" data-action="edit" data-id="${trade.id}">Edit</button>
          <button class="btn ghost" data-action="duplicate" data-id="${trade.id}">Duplicate</button>
          <button class="btn danger" data-action="delete" data-id="${trade.id}">Delete</button>
        </div>
      </td>
    </tr>
  `).join("");

  document.getElementById("trade-count").textContent = `${state.filteredTrades.length} trades`;
  document.getElementById("page-info").textContent = `Page ${state.page}`;
}

function updateFilters() {
  const trades = getTrades();
  const pairs = [...new Set(trades.map((trade) => trade.instrument).filter(Boolean))];
  const strategies = [...new Set(trades.map((trade) => trade.strategy).filter(Boolean))];
  const pairSelect = document.getElementById("filter-pair");
  const strategySelect = document.getElementById("filter-strategy");
  if (pairSelect) {
    pairSelect.innerHTML = `<option value="">All</option>${pairs.map((pair) => `<option value="${pair}">${pair}</option>`).join("")}`;
  }
  if (strategySelect) {
    strategySelect.innerHTML = `<option value="">All</option>${strategies.map((strategy) => `<option value="${strategy}">${strategy}</option>`).join("")}`;
  }
}

function applyFilters() {
  const trades = getTrades();
  const search = document.getElementById("search").value.toLowerCase();
  const start = document.getElementById("filter-start").value;
  const end = document.getElementById("filter-end").value;
  const pair = document.getElementById("filter-pair").value;
  const strategy = document.getElementById("filter-strategy").value;
  const session = document.getElementById("filter-session").value;
  const result = document.getElementById("filter-result").value;

  window.tradeState.filteredTrades = trades.filter((trade) => {
    const matchesSearch = [trade.instrument, trade.strategy, trade.notes].join(" ").toLowerCase().includes(search);
    const matchesStart = start ? trade.date >= start : true;
    const matchesEnd = end ? trade.date <= end : true;
    const matchesPair = pair ? trade.instrument === pair : true;
    const matchesStrategy = strategy ? trade.strategy === strategy : true;
    const matchesSession = session ? trade.session === session : true;
    const matchesResult = result ? (result === "win" ? trade.pl > 0 : result === "loss" ? trade.pl < 0 : trade.pl === 0) : true;
    return matchesSearch && matchesStart && matchesEnd && matchesPair && matchesStrategy && matchesSession && matchesResult;
  });
  window.tradeState.page = 1;
  renderTable();
}

async function openTradeDetails(trade) {
  const modal = document.getElementById("trade-detail-modal");
  const body = document.getElementById("trade-detail-body");
  if (!modal || !body) return;
  const screenshots = await getScreenshots(trade.id);
  body.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <h4>${trade.instrument} ${trade.side}</h4>
        <p class="muted">${trade.date} ${trade.time}</p>
        <p>P/L: ${formatCurrency(trade.pl)}</p>
        <p>R:R: ${Number(trade.rr || 0).toFixed(2)}</p>
        <p>Strategy: ${trade.strategy || "-"}</p>
        <p>Session: ${trade.session || "-"}</p>
      </div>
      <div class="card">
        <h4>Notes</h4>
        <p>${trade.notes || "No notes"}</p>
        <h4>Emotion</h4>
        <p>${trade.emotion || "-"}</p>
      </div>
    </div>
    <div class="card">
      <h4>Screenshots</h4>
      <div class="grid-3">
        ${screenshots.map((shot) => `
          <div class="card">
            <img class="trade-shot" src="${URL.createObjectURL(shot.blob)}" alt="${shot.name}" />
            <button class="btn danger" data-delete-shot="${shot.id}">Delete</button>
          </div>
        `).join("") || "<p class=\"muted\">No screenshots</p>"}
      </div>
    </div>
  `;
  body.querySelectorAll("[data-delete-shot]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await deleteScreenshot(btn.dataset.deleteShot);
      showToast("Screenshot deleted");
      openTradeDetails(trade);
    });
  });
  toggleModal(modal, true);
}

function setupTradePage() {
  if (document.body.dataset.page !== "trades") return;
  window.tradeState = {
    page: 1,
    pageSize: 8,
    filteredTrades: getTrades()
  };

  updateFilters();
  renderTable();

  document.getElementById("apply-filters").addEventListener("click", applyFilters);
  document.getElementById("reset-filters").addEventListener("click", () => {
    document.querySelectorAll(".filters input, .filters select").forEach((el) => (el.value = ""));
    applyFilters();
  });

  document.getElementById("prev-page").addEventListener("click", () => {
    if (window.tradeState.page > 1) {
      window.tradeState.page -= 1;
      renderTable();
    }
  });

  document.getElementById("next-page").addEventListener("click", () => {
    const totalPages = Math.ceil(window.tradeState.filteredTrades.length / window.tradeState.pageSize);
    if (window.tradeState.page < totalPages) {
      window.tradeState.page += 1;
      renderTable();
    }
  });

  document.getElementById("trade-table").addEventListener("click", (event) => {
    const action = event.target.dataset.action;
    const id = event.target.dataset.id;
    if (!action || !id) return;
    const trade = getTrades().find((item) => item.id === id);
    if (!trade) return;
    if (action === "view") {
      openTradeDetails(trade);
    }
    if (action === "edit") {
      openTradeModal(trade);
    }
    if (action === "duplicate") {
      saveTrade({ ...trade, id: null });
      showToast("Trade duplicated");
      refreshTrades();
    }
    if (action === "delete") {
      deleteTrade(id);
      showToast("Trade deleted");
      refreshTrades();
    }
  });

  document.getElementById("add-trade").addEventListener("click", () => openTradeModal());
  document.getElementById("add-trade-shortcut").addEventListener("click", () => openTradeModal());

  document.getElementById("open-import").addEventListener("click", () => toggleModal(document.getElementById("import-modal"), true));
  document.getElementById("open-export").addEventListener("click", () => toggleModal(document.getElementById("export-modal"), true));

  document.getElementById("import-confirm").addEventListener("click", () => {
    const file = document.getElementById("import-file").files[0];
    const mode = document.querySelector("input[name=import-mode]:checked").value;
    if (!file) return;
    if (file.name.endsWith(".csv")) {
      importCSV(file, mode);
    } else {
      importJSON(file, mode);
    }
    closeModals();
    showToast("Import complete");
  });

  if (window.location.hash === "#new") {
    openTradeModal();
  }
}

function openTradeModal(trade = null) {
  const modal = document.getElementById("trade-modal");
  const form = document.getElementById("trade-form");
  document.getElementById("trade-modal-title").textContent = trade ? "Edit Trade" : "Add Trade";
  form.reset();
  if (trade) {
    Object.keys(trade).forEach((key) => {
      if (form.elements[key]) {
        form.elements[key].value = trade[key];
      }
    });
    form.dataset.editId = trade.id;
  } else {
    form.dataset.editId = "";
  }
  toggleModal(modal, true);
}

function setupTradeForm() {
  const form = document.getElementById("trade-form");
  if (!form) return;

  const recalc = () => {
    const entry = Number(form.elements.entry.value || 0);
    const exit = Number(form.elements.exit.value || 0);
    const stop = Number(form.elements.stopLoss.value || 0);
    const side = form.elements.side.value;
    const lotSize = Number(form.elements.lotSize.value || 0);
    const pl = calculatePL(entry, exit, side, lotSize);
    const rr = calculateRR(entry, stop, exit, side);
    document.getElementById("calc-pl").textContent = formatCurrency(pl);
    document.getElementById("calc-rr").textContent = rr.toFixed(2);
    document.getElementById("calc-risk").textContent = `${form.elements.risk.value || 0}%`;
  };

  form.addEventListener("input", recalc);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const entry = Number(data.entry);
    const exit = Number(data.exit);
    const stop = Number(data.stopLoss);
    const lotSize = Number(data.lotSize);
    data.pl = calculatePL(entry, exit, data.side, lotSize);
    data.rr = calculateRR(entry, stop, exit, data.side);

    const screenshots = Array.from(form.elements.screenshots.files || []);
    if (form.dataset.editId) {
      updateTrade(form.dataset.editId, data);
      for (const file of screenshots) {
        await saveScreenshot(form.dataset.editId, file);
      }
      showToast("Trade updated");
    } else {
      const trade = saveTrade(data);
      for (const file of screenshots) {
        await saveScreenshot(trade.id, file);
      }
      showToast("Trade saved");
    }
    closeModals();
    refreshTrades();
  });
}

function refreshTrades() {
  if (document.body.dataset.page !== "trades") return;
  window.tradeState.filteredTrades = getTrades();
  updateFilters();
  renderTable();
}

function setupSettings() {
  if (document.body.dataset.page !== "settings") return;
  const form = document.getElementById("settings-form");
  const settings = getSettings();
  Object.keys(settings).forEach((key) => {
    if (form.elements[key]) form.elements[key].value = settings[key];
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    saveSettings(data);
    showToast("Settings saved");
  });

  document.getElementById("reset-data").addEventListener("click", () => {
    if (confirm("Reset all data? This cannot be undone.")) {
      localStorage.clear();
      showToast("All data reset");
    }
  });
}

function setupShortcuts() {
  window.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() === "n" && document.body.dataset.page === "trades") {
      openTradeModal();
    }
    if (event.key === "/" && document.getElementById("search")) {
      event.preventDefault();
      document.getElementById("search").focus();
    }
  });
}

function setupExports() {
  if (document.getElementById("export-dashboard")) {
    document.getElementById("export-dashboard").addEventListener("click", exportJSON);
  }
  if (document.getElementById("export-analytics")) {
    document.getElementById("export-analytics").addEventListener("click", exportCSV);
  }
  if (document.getElementById("export-quick")) {
    document.getElementById("export-quick").addEventListener("click", exportFullBackup);
  }
}

window.addEventListener("data-updated", () => {
  refreshTrades();
  refreshKPIs();
  refreshHero();
});

setupSidebar();
setupModalControls();
setupTradePage();
setupTradeForm();
setupSettings();
setupShortcuts();
setupExports();
refreshHero();
refreshKPIs();
