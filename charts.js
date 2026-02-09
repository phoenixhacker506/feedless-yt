import { getTrades } from "./storage.js";

const chartRegistry = new Map();

function formatCurrency(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value || 0);
}

function groupBy(trades, key) {
  return trades.reduce((acc, trade) => {
    const value = trade[key] || "Unknown";
    acc[value] = acc[value] || [];
    acc[value].push(trade);
    return acc;
  }, {});
}

function calculateTradePL(trade) {
  return Number(trade.pl || 0);
}

function buildEquityCurve(trades) {
  const sorted = [...trades].sort((a, b) => new Date(a.date) - new Date(b.date));
  let balance = 0;
  const labels = [];
  const data = [];
  sorted.forEach((trade) => {
    balance += calculateTradePL(trade);
    labels.push(trade.date);
    data.push(balance);
  });
  return { labels, data };
}

function buildWinRate(trades) {
  const wins = trades.filter((trade) => calculateTradePL(trade) > 0).length;
  const losses = trades.filter((trade) => calculateTradePL(trade) < 0).length;
  const breakeven = trades.length - wins - losses;
  return { labels: ["Wins", "Losses", "Breakeven"], data: [wins, losses, breakeven] };
}

function buildBarChart(trades, key) {
  const grouped = groupBy(trades, key);
  const labels = Object.keys(grouped);
  const data = labels.map((label) => grouped[label].reduce((sum, trade) => sum + calculateTradePL(trade), 0));
  return { labels, data };
}

function buildWinRateBy(trades, key) {
  const grouped = groupBy(trades, key);
  const labels = Object.keys(grouped);
  const data = labels.map((label) => {
    const list = grouped[label];
    const wins = list.filter((trade) => calculateTradePL(trade) > 0).length;
    return list.length ? Math.round((wins / list.length) * 100) : 0;
  });
  return { labels, data };
}

function buildMonthly(trades) {
  const grouped = trades.reduce((acc, trade) => {
    const month = new Date(trade.date).toLocaleString("default", { month: "short", year: "numeric" });
    acc[month] = (acc[month] || 0) + calculateTradePL(trade);
    return acc;
  }, {});
  const labels = Object.keys(grouped);
  const data = labels.map((label) => grouped[label]);
  return { labels, data };
}

function renderChart(id, config) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  if (canvas.clientWidth) {
    canvas.width = canvas.clientWidth;
  }
  const existing = chartRegistry.get(id);
  if (existing) {
    existing.config = config;
    existing.update();
    return;
  }
  chartRegistry.set(id, new Chart(canvas, config));
}

export function renderEquityCurve(trades, targetId = "equity-curve") {
  const { labels, data } = buildEquityCurve(trades);
  renderChart(targetId, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: "Equity",
        data,
        borderColor: "#22c55e",
        backgroundColor: "rgba(34,197,94,0.2)"
      }]
    }
  });
}

export function renderWinRate(trades, targetId = "win-rate") {
  const { labels, data } = buildWinRate(trades);
  renderChart(targetId, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: ["#22c55e", "#ef4444", "#6366f1"]
      }]
    }
  });
}

export function renderPairChart(trades, targetId = "pair-performance") {
  const { labels, data } = buildBarChart(trades, "instrument");
  renderChart(targetId, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "Net P/L",
        data,
        backgroundColor: "#6366f1"
      }]
    }
  });
}

export function renderStrategyChart(trades, targetId = "strategy-performance") {
  const { labels, data } = buildWinRateBy(trades, "strategy");
  renderChart(targetId, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "Win Rate",
        data,
        backgroundColor: "#22c55e"
      }]
    }
  });
}

export function renderMonthlyChart(trades, targetId = "monthly-performance") {
  const { labels, data } = buildMonthly(trades);
  renderChart(targetId, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "Monthly P/L",
        data,
        backgroundColor: data.map((value) => (value >= 0 ? "#22c55e" : "#ef4444"))
      }]
    }
  });
}

export function renderAnalyticsCharts() {
  const trades = getTrades();
  renderEquityCurve(trades, "analytics-equity");
  renderMonthlyChart(trades, "analytics-monthly");
  renderChart("pair-winrate", {
    type: "bar",
    data: buildWinRateBy(trades, "instrument")
  });
  renderChart("strategy-winrate", {
    type: "bar",
    data: buildWinRateBy(trades, "strategy")
  });
  renderChart("session-profit", {
    type: "bar",
    data: buildBarChart(trades, "session")
  });
}

export function updateAnalyticsSummary() {
  const trades = getTrades();
  if (!trades.length) return;
  const groupedByDay = trades.reduce((acc, trade) => {
    acc[trade.date] = (acc[trade.date] || 0) + calculateTradePL(trade);
    return acc;
  }, {});
  const entries = Object.entries(groupedByDay);
  const best = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
  const worst = entries.reduce((a, b) => (b[1] < a[1] ? b : a));
  const wins = trades.filter((trade) => calculateTradePL(trade) > 0);
  const losses = trades.filter((trade) => calculateTradePL(trade) < 0);
  const avgWin = wins.reduce((sum, trade) => sum + calculateTradePL(trade), 0) / (wins.length || 1);
  const avgLoss = losses.reduce((sum, trade) => sum + calculateTradePL(trade), 0) / (losses.length || 1);
  const expectancy = (avgWin * (wins.length / trades.length)) + (avgLoss * (losses.length / trades.length));
  const profitFactor = Math.abs(avgWin / (avgLoss || 1));

  document.getElementById("best-day").textContent = `${best[0]} (${formatCurrency(best[1])})`;
  document.getElementById("worst-day").textContent = `${worst[0]} (${formatCurrency(worst[1])})`;
  document.getElementById("avg-win").textContent = formatCurrency(avgWin);
  document.getElementById("avg-loss").textContent = formatCurrency(avgLoss);
  document.getElementById("expectancy").textContent = formatCurrency(expectancy);
  document.getElementById("profit-factor").textContent = profitFactor.toFixed(2);
}

if (document.body.dataset.page === "dashboard") {
  const trades = getTrades();
  renderEquityCurve(trades);
  renderWinRate(trades);
  renderPairChart(trades);
  renderStrategyChart(trades);
  renderMonthlyChart(trades);
}

if (document.body.dataset.page === "analytics") {
  renderAnalyticsCharts();
  updateAnalyticsSummary();
}
