import { getTrades } from "./storage.js";

let currentDate = new Date();

function formatCurrency(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value || 0);
}

export function colorScale(value) {
  if (value > 0) {
    return value > 500 ? "positive-strong" : "positive";
  }
  if (value < 0) {
    return value < -500 ? "negative-strong" : "negative";
  }
  return "";
}

export function dayDetails(date, trades) {
  const modal = document.getElementById("day-modal");
  const body = document.getElementById("day-modal-body");
  const title = document.getElementById("day-modal-title");
  if (!modal || !body) return;
  title.textContent = `Trades on ${date}`;
  if (!trades.length) {
    body.innerHTML = "<p class=\"muted\">No trades on this day.</p>";
  } else {
    body.innerHTML = trades
      .map((trade) => `
        <div class="card">
          <strong>${trade.instrument} ${trade.side}</strong>
          <p class="muted">P/L: ${formatCurrency(trade.pl)} | Strategy: ${trade.strategy || "-"}</p>
          <p>${trade.notes || ""}</p>
        </div>
      `)
      .join("");
  }
  modal.classList.add("open");
}

export function generateHeatmap() {
  const heatmap = document.getElementById("heatmap");
  if (!heatmap) return;
  const trades = getTrades();
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const label = document.getElementById("heatmap-month");
  label.textContent = currentDate.toLocaleString("default", { month: "long", year: "numeric" });

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDay = firstDay.getDay();
  const totalDays = lastDay.getDate();

  const grouped = trades.reduce((acc, trade) => {
    if (trade.date) {
      acc[trade.date] = (acc[trade.date] || 0) + Number(trade.pl || 0);
    }
    return acc;
  }, {});

  heatmap.innerHTML = `
    <div class="weekday">
      ${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d) => `<span>${d}</span>`).join("")}
    </div>
    <div class="heatmap-grid"></div>
  `;

  const grid = heatmap.querySelector(".heatmap-grid");
  for (let i = 0; i < startDay; i += 1) {
    const empty = document.createElement("div");
    empty.className = "heatmap-cell";
    grid.appendChild(empty);
  }

  for (let day = 1; day <= totalDays; day += 1) {
    const date = new Date(year, month, day);
    const iso = date.toISOString().slice(0, 10);
    const value = grouped[iso] || 0;
    const cell = document.createElement("div");
    cell.className = `heatmap-cell ${colorScale(value)}`;
    cell.innerHTML = `
      <strong>${day}</strong>
      <div class="muted">${formatCurrency(value)}</div>
    `;
    cell.addEventListener("click", () => {
      const dayTrades = trades.filter((trade) => trade.date === iso);
      dayDetails(iso, dayTrades);
    });
    grid.appendChild(cell);
  }
}

if (document.body.dataset.page === "dashboard") {
  generateHeatmap();
  document.getElementById("prev-month").addEventListener("click", () => {
    currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
    generateHeatmap();
  });
  document.getElementById("next-month").addEventListener("click", () => {
    currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);
    generateHeatmap();
  });
}
