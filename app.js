(function () {
  "use strict";

  const STORAGE_KEY = "alphaagent-ai-mvp-state-v1";
  const MAX_HISTORY = 140;

  const SYMBOLS = [
    { symbol: "SPY", name: "S&P 500 ETF", sector: "Index", start: 515, beta: 1.0, drift: 0.00035, vol: 0.007, adv: 78000000 },
    { symbol: "QQQ", name: "Nasdaq 100 ETF", sector: "Index", start: 445, beta: 1.18, drift: 0.00042, vol: 0.009, adv: 54000000 },
    { symbol: "AAPL", name: "Apple", sector: "Technology", start: 192, beta: 1.09, drift: 0.00032, vol: 0.011, adv: 63000000 },
    { symbol: "MSFT", name: "Microsoft", sector: "Technology", start: 430, beta: 1.05, drift: 0.00038, vol: 0.01, adv: 25000000 },
    { symbol: "NVDA", name: "Nvidia", sector: "Semiconductors", start: 122, beta: 1.72, drift: 0.00055, vol: 0.018, adv: 360000000 },
    { symbol: "JPM", name: "JPMorgan Chase", sector: "Financials", start: 203, beta: 1.12, drift: 0.00024, vol: 0.01, adv: 9100000 },
    { symbol: "XLE", name: "Energy Select ETF", sector: "Energy", start: 92, beta: 0.92, drift: 0.00018, vol: 0.012, adv: 23000000 },
    { symbol: "TLT", name: "20+ Year Treasury ETF", sector: "Rates", start: 91, beta: -0.22, drift: 0.00006, vol: 0.008, adv: 43000000 }
  ];

  const AGENT_BLUEPRINT = [
    { key: "data", title: "Data Ingestion Agent" },
    { key: "intel", title: "Market Intel Agent" },
    { key: "signal", title: "Signal Agent" },
    { key: "master", title: "Master Orchestration Agent" },
    { key: "risk", title: "Risk Guardian Agent" },
    { key: "execution", title: "Trade Executor Agent" },
    { key: "learning", title: "Learning Loop" }
  ];

  let state = loadState();
  let tickTimer = null;

  const els = {};

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    cacheElements();
    bindEvents();

    if (!state.lastAgentSteps.length) {
      runAgentCycle({ execute: false, silent: true });
    }

    render();
    startTicker();
  }

  function cacheElements() {
    [
      "market-clock", "view-title", "pause-button", "run-cycle", "run-cycle-agents", "reset-demo",
      "metric-equity", "metric-equity-change", "metric-sharpe", "metric-drawdown",
      "metric-drawdown-status", "metric-latency", "cycle-count", "equity-chart",
      "signal-list", "risk-stack", "allocation-list", "agent-chain", "decision-log",
      "strategy-input", "parse-strategy", "save-strategy", "parsed-rules", "backtest-chart",
      "backtest-status", "backtest-metrics", "positions-table", "orders-table",
      "risk-controls", "compliance-list"
    ].forEach((id) => {
      els[id] = document.getElementById(id);
    });
  }

  function bindEvents() {
    document.querySelectorAll(".nav-item").forEach((button) => {
      button.addEventListener("click", () => switchView(button.dataset.view));
    });

    els["run-cycle"].addEventListener("click", () => runAgentCycle({ execute: true }));
    els["run-cycle-agents"].addEventListener("click", () => runAgentCycle({ execute: true }));
    els["pause-button"].addEventListener("click", togglePause);
    els["reset-demo"].addEventListener("click", resetDemo);
    els["parse-strategy"].addEventListener("click", parseAndBacktest);
    els["save-strategy"].addEventListener("click", saveStrategy);
  }

  function switchView(view) {
    document.querySelectorAll(".nav-item").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.view === view);
    });
    document.querySelectorAll(".view").forEach((section) => {
      section.classList.toggle("is-active", section.id === `${view}-view`);
    });
    const titles = {
      dashboard: "Mission Control",
      agents: "Agent Workflow",
      strategy: "Strategy Builder",
      portfolio: "Portfolio",
      risk: "Risk Guard"
    };
    els["view-title"].textContent = titles[view] || "AlphaAgent AI";
    renderCharts();
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return normalizeState(JSON.parse(saved));
      }
    } catch (error) {
      console.warn("Could not load local state", error);
    }
    return createInitialState();
  }

  function normalizeState(input) {
    const fresh = createInitialState();
    return {
      ...fresh,
      ...input,
      risk: { ...fresh.risk, ...(input.risk || {}) },
      market: { ...fresh.market, ...(input.market || {}) },
      portfolio: { ...fresh.portfolio, ...(input.portfolio || {}) },
      orders: Array.isArray(input.orders) ? input.orders : fresh.orders,
      decisions: Array.isArray(input.decisions) ? input.decisions : fresh.decisions,
      lastSignals: Array.isArray(input.lastSignals) ? input.lastSignals : fresh.lastSignals,
      lastCompliance: Array.isArray(input.lastCompliance) ? input.lastCompliance : fresh.lastCompliance,
      lastAgentSteps: Array.isArray(input.lastAgentSteps) ? input.lastAgentSteps : fresh.lastAgentSteps,
      backtest: input.backtest || fresh.backtest
    };
  }

  function createInitialState() {
    const market = createMarket();
    const portfolio = {
      cash: 18250,
      positions: [
        { symbol: "SPY", qty: 80, avgCost: 506.8 },
        { symbol: "NVDA", qty: 120, avgCost: 116.2 },
        { symbol: "MSFT", qty: 35, avgCost: 420.1 },
        { symbol: "TLT", qty: 120, avgCost: 93.5 }
      ]
    };

    const stateDraft = {
      market,
      portfolio,
      equityHistory: [],
      equityStart: 100000,
      orders: [],
      decisions: [],
      lastSignals: [],
      lastCompliance: [],
      lastAgentSteps: [],
      lastLatency: 0,
      cycles: 0,
      paused: false,
      savedStrategies: [],
      risk: {
        maxPositionPct: 18,
        maxDrawdownPct: 15,
        dailyLossPct: 3,
        maxSectorPct: 35,
        minConfidence: 63,
        allowShort: false,
        paperOnly: true
      },
      backtest: createEmptyBacktest()
    };

    stateDraft.equityHistory = seedEquityHistory(stateDraft);
    return stateDraft;
  }

  function createMarket() {
    const random = seededRandom(3911);
    const assets = {};
    SYMBOLS.forEach((asset, index) => {
      let price = asset.start;
      const history = [];
      let sentiment = 54 + index * 3;

      for (let i = 0; i < 80; i += 1) {
        const shock = (random() - 0.5) * asset.vol * 2;
        const cycle = Math.sin((i + index * 7) / 8) * asset.vol * 0.38;
        price = Math.max(8, price * (1 + asset.drift + shock + cycle));
        sentiment = clamp(sentiment + (random() - 0.5) * 2.4, 10, 92);
        history.push(round(price, 2));
      }

      assets[asset.symbol] = {
        ...asset,
        price: round(price, 2),
        history,
        sentiment: round(sentiment, 1),
        lastNews: "No material update"
      };
    });

    return {
      tick: 80,
      assets,
      clock: new Date().toISOString()
    };
  }

  function seedEquityHistory(draft) {
    const history = [];
    const current = portfolioValue(draft);
    let value = current * 0.965;
    for (let i = 0; i < 60; i += 1) {
      const trend = 0.0009 + Math.sin(i / 9) * 0.0012;
      value = value * (1 + trend);
      history.push(round(value, 2));
    }
    history.push(round(current, 2));
    return history;
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function startTicker() {
    stopTicker();
    tickTimer = window.setInterval(() => {
      if (!state.paused) {
        marketTick();
        render();
      }
    }, 3200);
  }

  function stopTicker() {
    if (tickTimer) {
      window.clearInterval(tickTimer);
    }
  }

  function marketTick() {
    const random = seededRandom(Date.now() + state.market.tick * 17);
    const newsPool = [
      "earnings revision watched",
      "volume above baseline",
      "macro factor stable",
      "sector rotation detected",
      "volatility compression",
      "liquidity normal"
    ];

    Object.values(state.market.assets).forEach((asset, index) => {
      const drift = asset.drift + Math.sin((state.market.tick + index * 4) / 11) * asset.vol * 0.18;
      const shock = (random() - 0.5) * asset.vol * 2.2;
      const price = Math.max(8, asset.price * (1 + drift + shock));
      asset.price = round(price, 2);
      asset.history.push(asset.price);
      asset.history = asset.history.slice(-MAX_HISTORY);
      asset.sentiment = round(clamp(asset.sentiment + (random() - 0.48) * 3.6, 8, 96), 1);
      asset.lastNews = newsPool[(state.market.tick + index) % newsPool.length];
    });

    state.market.tick += 1;
    state.market.clock = new Date().toISOString();
    state.equityHistory.push(round(portfolioValue(state), 2));
    state.equityHistory = state.equityHistory.slice(-MAX_HISTORY);
    saveState();
  }

  function runAgentCycle(options = {}) {
    const { execute = true, silent = false } = options;
    const started = performance.now();
    marketTick();

    const marketIntel = buildMarketIntel();
    const signals = generateSignals(marketIntel);
    const candidates = signals.filter((signal) => {
      if (signal.action === "HOLD") return false;
      return signal.confidence >= state.risk.minConfidence;
    }).slice(0, 4);

    const validations = candidates.map((signal) => validateIntent(signal));
    const approved = validations.filter((item) => item.approved && item.qty > 0);
    const fills = [];

    if (execute && state.risk.paperOnly) {
      approved.forEach((intent) => {
        const order = executeOrder(intent);
        if (order) fills.push(order);
      });
    }

    const topSignals = signals.slice(0, 5);
    const vetoed = validations.filter((item) => !item.approved);
    const summary = approved.length
      ? `${approved.length} approved, ${fills.length} filled`
      : `${vetoed.length || candidates.length || 0} reviewed, no fill`;

    state.lastSignals = topSignals;
    state.lastCompliance = flattenCompliance(validations);
    state.lastAgentSteps = [
      agentStep("data", `${Object.keys(state.market.assets).length} symbols normalized`, "Quotes, synthetic sentiment, and portfolio marks refreshed."),
      agentStep("intel", `${marketIntel.alerts.length} market alerts`, marketIntel.alerts.join(" ")),
      agentStep("signal", `${signals.length} signals scored`, `Top candidate: ${topSignals[0].symbol} ${topSignals[0].action} at ${topSignals[0].confidence} confidence.`),
      agentStep("master", `${candidates.length} intents proposed`, candidates.length ? candidates.map((item) => `${item.symbol} ${item.action}`).join(", ") : "No signal cleared confidence threshold."),
      agentStep("risk", summary, validations.length ? validations.map((item) => `${item.symbol}: ${item.reason}`).join(" ") : "No risk review required."),
      agentStep("execution", fills.length ? `${fills.length} paper orders filled` : "No paper order submitted", fills.length ? fills.map((item) => `${item.side} ${item.qty} ${item.symbol}`).join(", ") : "Execution layer stayed flat."),
      agentStep("learning", "Outcome queued", "Cycle metrics stored for calibration and drift monitoring.")
    ];

    const latency = Math.max(18, Math.round(performance.now() - started + 80 + Math.random() * 70));
    state.lastLatency = latency;
    state.cycles += silent ? 0 : 1;

    appendDecision({
      title: fills.length ? "Approved paper execution" : "No trade executed",
      detail: buildDecisionDetail(candidates, validations, fills),
      status: fills.length ? "approved" : "reviewed"
    });

    state.equityHistory.push(round(portfolioValue(state), 2));
    state.equityHistory = state.equityHistory.slice(-MAX_HISTORY);
    saveState();

    if (!silent) {
      render();
      switchView(document.querySelector(".nav-item.is-active")?.dataset.view || "dashboard");
    }
  }

  function buildMarketIntel() {
    const assets = Object.values(state.market.assets);
    const highSentiment = assets.filter((asset) => asset.sentiment >= 68).map((asset) => asset.symbol);
    const lowSentiment = assets.filter((asset) => asset.sentiment <= 38).map((asset) => asset.symbol);
    const volatile = assets.filter((asset) => realizedVol(asset.history) > asset.vol * 100 * 1.4).map((asset) => asset.symbol);
    const alerts = [];

    alerts.push(highSentiment.length ? `Positive sentiment: ${highSentiment.join(", ")}.` : "No broad positive sentiment cluster.");
    alerts.push(lowSentiment.length ? `Weak sentiment: ${lowSentiment.join(", ")}.` : "Weak sentiment contained.");
    alerts.push(volatile.length ? `Volatility watch: ${volatile.join(", ")}.` : "Volatility within normal band.");

    return { alerts };
  }

  function generateSignals(marketIntel) {
    return Object.values(state.market.assets).map((asset) => {
      const history = asset.history;
      const momentum = pctChange(history[history.length - 1], history[Math.max(0, history.length - 21)]);
      const shortMomentum = pctChange(history[history.length - 1], history[Math.max(0, history.length - 6)]);
      const vol = realizedVol(history);
      const sentimentScore = asset.sentiment - 50;
      const rawScore = momentum * 240 + shortMomentum * 160 + sentimentScore * 0.82 - vol * 0.35;
      let action = "HOLD";
      if (rawScore > 17) action = "BUY";
      if (rawScore < -18) action = "SELL";
      const confidence = clamp(Math.round(50 + Math.abs(rawScore) * 1.25 + Math.max(0, asset.sentiment - 58) * 0.5), 35, 94);
      const riskReward = action === "BUY"
        ? round(clamp(1.1 + momentum * 18 + asset.sentiment / 180, 0.8, 3.8), 2)
        : round(clamp(1.0 + Math.abs(momentum) * 14 + (70 - asset.sentiment) / 140, 0.7, 3.4), 2);

      return {
        symbol: asset.symbol,
        name: asset.name,
        sector: asset.sector,
        action,
        confidence,
        score: round(rawScore, 1),
        momentum: round(momentum * 100, 2),
        sentiment: asset.sentiment,
        riskReward,
        thesis: buildThesis(asset, action, momentum, marketIntel)
      };
    }).sort((a, b) => b.confidence - a.confidence || Math.abs(b.score) - Math.abs(a.score));
  }

  function buildThesis(asset, action, momentum, marketIntel) {
    const direction = action === "BUY" ? "upside continuation" : action === "SELL" ? "de-risking" : "watchlist";
    const sent = asset.sentiment >= 60 ? "supportive sentiment" : asset.sentiment <= 40 ? "weak sentiment" : "neutral sentiment";
    const trend = momentum >= 0 ? "positive 20-period momentum" : "negative 20-period momentum";
    return `${direction} case with ${trend}, ${sent}, and ${asset.lastNews}.`;
  }

  function validateIntent(signal) {
    const asset = state.market.assets[signal.symbol];
    const value = portfolioValue(state);
    const position = getPosition(signal.symbol);
    const price = asset.price;
    let action = signal.action;
    let qty = Math.max(1, Math.floor((value * 0.055 * (signal.confidence / 70)) / price));
    const checks = [];
    let approved = true;
    let reason = "approved";

    if (signal.confidence < state.risk.minConfidence) {
      approved = false;
      reason = "below confidence threshold";
      checks.push(check("Confidence", false, `${signal.confidence} below ${state.risk.minConfidence}`));
    } else {
      checks.push(check("Confidence", true, `${signal.confidence} meets threshold`));
    }

    const drawdown = currentDrawdown(state);
    if (drawdown > state.risk.maxDrawdownPct) {
      approved = false;
      reason = "drawdown circuit breaker";
      checks.push(check("Drawdown", false, `${formatPct(drawdown)} exceeds limit`));
    } else {
      checks.push(check("Drawdown", true, `${formatPct(drawdown)} within limit`));
    }

    const dayLoss = dailyChangePct(state) * -1;
    if (dayLoss > state.risk.dailyLossPct) {
      approved = false;
      reason = "daily loss limit";
      checks.push(check("Daily loss", false, `${formatPct(dayLoss)} loss exceeds limit`));
    } else {
      checks.push(check("Daily loss", true, "within intraday guardrail"));
    }

    if (action === "SELL" && (!position || position.qty <= 0)) {
      if (!state.risk.allowShort) {
        approved = false;
        reason = "short sale blocked";
        checks.push(check("Short sale", false, "no long position and shorts disabled"));
      } else {
        checks.push(check("Short sale", true, "shorting enabled"));
      }
    }

    if (action === "SELL" && position) {
      qty = Math.min(qty, position.qty);
    }

    const currentPositionValue = position ? position.qty * price : 0;
    const projectedPositionValue = action === "BUY"
      ? currentPositionValue + qty * price
      : Math.max(0, currentPositionValue - qty * price);
    const projectedPositionPct = projectedPositionValue / value * 100;

    if (projectedPositionPct > state.risk.maxPositionPct) {
      const allowedDollars = Math.max(0, value * state.risk.maxPositionPct / 100 - currentPositionValue);
      const reducedQty = Math.floor(allowedDollars / price);
      qty = Math.max(0, Math.min(qty, reducedQty));
      if (qty <= 0) {
        approved = false;
        reason = "position limit";
        checks.push(check("Position size", false, `${signal.symbol} would exceed ${state.risk.maxPositionPct}%`));
      } else {
        checks.push(check("Position size", true, `reduced to ${qty} shares`));
      }
    } else {
      checks.push(check("Position size", true, `${formatPct(projectedPositionPct)} projected`));
    }

    if (action === "BUY") {
      const sectorPct = projectedSectorPct(signal.sector, signal.symbol, qty, price);
      if (sectorPct > state.risk.maxSectorPct) {
        approved = false;
        reason = "sector concentration";
        checks.push(check("Sector exposure", false, `${signal.sector} would reach ${formatPct(sectorPct)}`));
      } else {
        checks.push(check("Sector exposure", true, `${signal.sector} at ${formatPct(sectorPct)}`));
      }

      const cost = qty * price;
      if (cost > state.portfolio.cash) {
        qty = Math.floor(state.portfolio.cash / price);
        if (qty <= 0) {
          approved = false;
          reason = "cash constraint";
          checks.push(check("Cash", false, "insufficient cash"));
        } else {
          checks.push(check("Cash", true, `reduced to ${qty} shares`));
        }
      } else {
        checks.push(check("Cash", true, "cash available"));
      }
    }

    const notional = qty * price;
    if (notional > asset.adv * price * 0.003) {
      approved = false;
      reason = "liquidity limit";
      checks.push(check("Liquidity", false, "order too large versus ADV"));
    } else {
      checks.push(check("Liquidity", true, "well below ADV threshold"));
    }

    return {
      ...signal,
      approved: approved && qty > 0,
      qty,
      price,
      reason,
      checks
    };
  }

  function executeOrder(intent) {
    const side = intent.action;
    const symbol = intent.symbol;
    const price = intent.price;
    const qty = intent.qty;
    const notional = round(qty * price, 2);

    if (qty <= 0) return null;

    if (side === "BUY") {
      if (notional > state.portfolio.cash) return null;
      const existing = getPosition(symbol);
      if (existing) {
        const currentValue = existing.qty * existing.avgCost;
        existing.avgCost = round((currentValue + notional) / (existing.qty + qty), 2);
        existing.qty += qty;
      } else {
        state.portfolio.positions.push({ symbol, qty, avgCost: price });
      }
      state.portfolio.cash = round(state.portfolio.cash - notional, 2);
    }

    if (side === "SELL") {
      const existing = getPosition(symbol);
      if (!existing || existing.qty <= 0) return null;
      const sellQty = Math.min(qty, existing.qty);
      existing.qty -= sellQty;
      state.portfolio.cash = round(state.portfolio.cash + sellQty * price, 2);
      if (existing.qty <= 0) {
        state.portfolio.positions = state.portfolio.positions.filter((item) => item.symbol !== symbol);
      }
    }

    const order = {
      id: `ORD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      time: new Date().toISOString(),
      side,
      symbol,
      qty,
      price,
      status: "FILLED"
    };
    state.orders.unshift(order);
    state.orders = state.orders.slice(0, 80);
    return order;
  }

  function parseAndBacktest() {
    const prompt = els["strategy-input"].value.trim();
    const parsed = parseStrategy(prompt);
    const backtest = runBacktest(parsed, prompt);
    state.backtest = { parsed, series: backtest.series, metrics: backtest.metrics, prompt };
    appendDecision({
      title: "Strategy parsed",
      detail: `${parsed.universe.join(", ")} with ${parsed.entrySignal} and ${parsed.exitRule}.`,
      status: "strategy"
    });
    saveState();
    renderStrategy();
  }

  function saveStrategy() {
    const prompt = els["strategy-input"].value.trim();
    if (!prompt) return;
    const parsed = parseStrategy(prompt);
    state.savedStrategies.unshift({ prompt, parsed, createdAt: new Date().toISOString() });
    state.savedStrategies = state.savedStrategies.slice(0, 12);
    appendDecision({ title: "Strategy saved", detail: parsed.entrySignal, status: "strategy" });
    saveState();
    renderStrategy();
  }

  function parseStrategy(prompt) {
    const text = prompt.toLowerCase();
    let universe = SYMBOLS.map((asset) => asset.symbol);
    if (text.includes("mega-cap") || text.includes("tech")) {
      universe = ["AAPL", "MSFT", "NVDA", "QQQ"];
    }
    if (text.includes("etf")) {
      universe = ["SPY", "QQQ", "XLE", "TLT"];
    }
    if (text.includes("energy")) {
      universe = ["XLE"];
    }

    const sentimentMatch = text.match(/sentiment(?: is)? (?:above|over|greater than) (\d+)/);
    const positionMatch = text.match(/position size to (\d+(?:\.\d+)?)%|position size .*?(\d+(?:\.\d+)?)%/);
    const gainMatch = text.match(/(\d+(?:\.\d+)?)% gain|take profit .*?(\d+(?:\.\d+)?)%/);
    const lossMatch = text.match(/(\d+(?:\.\d+)?)% stop|stop loss .*?(\d+(?:\.\d+)?)%/);
    const sentiment = sentimentMatch ? Number(sentimentMatch[1]) : 58;
    const maxPosition = firstNumber(positionMatch, 10);
    const takeProfit = firstNumber(gainMatch, 3);
    const stopLoss = firstNumber(lossMatch, 1.5);
    const usesMomentum = text.includes("momentum") || text.includes("trend");
    const usesMeanReversion = text.includes("oversold") || text.includes("mean") || text.includes("rsi");

    return {
      universe,
      sentiment,
      maxPosition,
      takeProfit,
      stopLoss,
      entrySignal: usesMeanReversion
        ? `RSI or oversold rebound with sentiment above ${sentiment}`
        : usesMomentum
          ? `20-period momentum positive with sentiment above ${sentiment}`
          : `score composite above threshold with sentiment above ${sentiment}`,
      exitRule: `take profit ${takeProfit}%, stop loss ${stopLoss}%`,
      mode: usesMeanReversion ? "mean-reversion" : "momentum"
    };
  }

  function runBacktest(parsed, prompt) {
    const random = seededRandom(hashString(prompt));
    let equity = 100000;
    let peak = equity;
    let maxDrawdown = 0;
    let wins = 0;
    let trades = 0;
    const returns = [];
    const series = [equity];

    for (let day = 1; day <= 252; day += 1) {
      const regime = Math.sin(day / 38) * 0.004;
      const breadth = (random() - 0.48) * 0.014;
      const strategyEdge = parsed.mode === "momentum" ? 0.00055 : 0.00042;
      const sentimentEdge = (parsed.sentiment - 50) / 100000;
      const riskDrag = parsed.maxPosition > 15 ? -0.00008 : 0.00003;
      let dailyReturn = regime + breadth + strategyEdge + sentimentEdge + riskDrag;

      if (random() < 0.035) {
        dailyReturn -= parsed.stopLoss / 100 * (0.55 + random() * 0.45);
        trades += 1;
      } else if (random() < 0.06) {
        dailyReturn += parsed.takeProfit / 100 * (0.35 + random() * 0.35);
        trades += 1;
        wins += 1;
      }

      equity = Math.max(1000, equity * (1 + dailyReturn));
      peak = Math.max(peak, equity);
      maxDrawdown = Math.max(maxDrawdown, (peak - equity) / peak * 100);
      returns.push(dailyReturn);
      series.push(round(equity, 2));
    }

    const totalReturn = (equity / 100000 - 1) * 100;
    const sharpe = calculateSharpeFromReturns(returns);
    return {
      series,
      metrics: {
        totalReturn: round(totalReturn, 2),
        sharpe: round(sharpe, 2),
        maxDrawdown: round(maxDrawdown, 2),
        winRate: trades ? round(wins / trades * 100, 1) : 0,
        trades
      }
    };
  }

  function render() {
    renderHeader();
    renderDashboard();
    renderAgents();
    renderPortfolio();
    renderRisk();
    renderStrategy();
    renderCharts();
  }

  function renderHeader() {
    const clock = new Date(state.market.clock);
    els["market-clock"].textContent = `Simulator tick ${state.market.tick} - ${clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    els["pause-button"].textContent = state.paused ? ">" : "||";
    els["pause-button"].setAttribute("aria-label", state.paused ? "Resume market ticks" : "Pause market ticks");
  }

  function renderDashboard() {
    const value = portfolioValue(state);
    const daily = dailyChangePct(state);
    const drawdown = currentDrawdown(state);
    const sharpe = estimateSharpe(state.equityHistory);

    els["metric-equity"].textContent = formatCurrency(value);
    els["metric-equity-change"].textContent = `${daily >= 0 ? "+" : ""}${daily.toFixed(2)}% today`;
    els["metric-equity-change"].className = daily >= 0 ? "positive" : "negative";
    els["metric-sharpe"].textContent = sharpe.toFixed(2);
    els["metric-drawdown"].textContent = formatPct(drawdown);
    els["metric-drawdown-status"].textContent = drawdown <= state.risk.maxDrawdownPct ? "within guardrail" : "circuit breaker";
    els["metric-latency"].textContent = `${state.lastLatency} ms`;
    els["cycle-count"].textContent = `${state.cycles} cycles`;

    renderSignalList();
    renderRiskStack();
    renderAllocation();
  }

  function renderSignalList() {
    const root = els["signal-list"];
    root.replaceChildren();
    state.lastSignals.slice(0, 5).forEach((signal) => {
      const item = div("signal-item");
      const top = div("signal-topline");
      top.append(span("ticker", signal.symbol));
      top.append(span(`action ${signal.action.toLowerCase()}`, signal.action));
      item.append(top);
      item.append(progress("confidence", signal.confidence));
      item.append(text("p", signal.thesis));
      item.append(span("meta-text", `Confidence ${signal.confidence} - Risk/reward ${signal.riskReward}:1 - Sentiment ${signal.sentiment}`));
      root.append(item);
    });
  }

  function renderRiskStack() {
    const value = portfolioValue(state);
    const largest = largestPositionPct(state);
    const drawdown = currentDrawdown(state);
    const dailyLoss = Math.max(0, -dailyChangePct(state));
    const sector = largestSectorPct(state);
    const cashPct = state.portfolio.cash / value * 100;
    const items = [
      { label: "Max position", value: largest, limit: state.risk.maxPositionPct },
      { label: "Max drawdown", value: drawdown, limit: state.risk.maxDrawdownPct },
      { label: "Daily loss", value: dailyLoss, limit: state.risk.dailyLossPct },
      { label: "Sector concentration", value: sector, limit: state.risk.maxSectorPct },
      { label: "Cash reserve", value: cashPct, limit: 100, inverse: true }
    ];
    const root = els["risk-stack"];
    root.replaceChildren();
    items.forEach((item) => {
      const ratio = clamp(item.value / item.limit * 100, 0, 100);
      const row = div("risk-item");
      const top = div("risk-topline");
      top.append(strong(item.label));
      top.append(span(item.value > item.limit && !item.inverse ? "negative" : "positive", formatPct(item.value)));
      row.append(top);
      const track = div("risk-track");
      const fill = div(`risk-fill ${ratio > 85 && !item.inverse ? "danger" : ratio > 65 && !item.inverse ? "warn" : ""}`);
      fill.style.width = `${ratio}%`;
      track.append(fill);
      row.append(track);
      row.append(text("p", item.inverse ? "Available buying power." : `Limit ${formatPct(item.limit)}.`));
      root.append(row);
    });
  }

  function renderAllocation() {
    const root = els["allocation-list"];
    const total = portfolioValue(state);
    const sectors = new Map();
    state.portfolio.positions.forEach((position) => {
      const asset = state.market.assets[position.symbol];
      const current = sectors.get(asset.sector) || 0;
      sectors.set(asset.sector, current + position.qty * asset.price);
    });
    sectors.set("Cash", state.portfolio.cash);

    root.replaceChildren();
    Array.from(sectors.entries())
      .sort((a, b) => b[1] - a[1])
      .forEach(([sector, amount], index) => {
        const pct = amount / total * 100;
        const row = div("allocation-item");
        const top = div("allocation-topline");
        top.append(strong(sector));
        top.append(span("meta-text", `${formatCurrency(amount)} - ${formatPct(pct)}`));
        row.append(top);
        const track = div("allocation-track");
        const fill = div("allocation-fill");
        fill.style.width = `${clamp(pct, 2, 100)}%`;
        fill.style.background = ["#3969a9", "#1f7a5d", "#b7791f", "#7052a0", "#1e8a94"][index % 5];
        track.append(fill);
        row.append(track);
        root.append(row);
      });
  }

  function renderAgents() {
    const root = els["agent-chain"];
    root.replaceChildren();
    const steps = state.lastAgentSteps.length
      ? state.lastAgentSteps
      : AGENT_BLUEPRINT.map((agent, index) => agentStep(agent.key, agent.title, "Waiting for first cycle.", index + 1));

    steps.forEach((step, index) => {
      const item = div("agent-step");
      item.dataset.step = String(index + 1);
      item.append(strong(step.title));
      item.append(text("p", step.output));
      item.append(span("meta-text", step.detail));
      root.append(item);
    });

    const log = els["decision-log"];
    log.replaceChildren();
    state.decisions.slice(0, 30).forEach((decision) => {
      const item = div("decision-item");
      const top = div("decision-topline");
      top.append(strong(decision.title));
      top.append(text("time", new Date(decision.time).toLocaleString()));
      item.append(top);
      item.append(text("p", decision.detail));
      log.append(item);
    });
  }

  function renderPortfolio() {
    const positionsRoot = els["positions-table"];
    positionsRoot.replaceChildren();

    state.portfolio.positions.forEach((position) => {
      const asset = state.market.assets[position.symbol];
      const value = position.qty * asset.price;
      const pnl = (asset.price - position.avgCost) * position.qty;
      const row = document.createElement("tr");
      [
        position.symbol,
        asset.sector,
        String(position.qty),
        formatCurrency(position.avgCost),
        formatCurrency(asset.price),
        formatCurrency(value),
        formatCurrency(pnl)
      ].forEach((cell, index) => {
        const td = document.createElement("td");
        td.textContent = cell;
        if (index === 6) td.className = pnl >= 0 ? "positive" : "negative";
        row.append(td);
      });
      positionsRoot.append(row);
    });

    const cashRow = document.createElement("tr");
    ["Cash", "Cash", "-", "-", "-", formatCurrency(state.portfolio.cash), "-"].forEach((cell) => {
      const td = document.createElement("td");
      td.textContent = cell;
      cashRow.append(td);
    });
    positionsRoot.append(cashRow);

    const ordersRoot = els["orders-table"];
    ordersRoot.replaceChildren();
    state.orders.slice(0, 40).forEach((order) => {
      const row = document.createElement("tr");
      [
        new Date(order.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        order.side,
        order.symbol,
        String(order.qty),
        formatCurrency(order.price),
        order.status
      ].forEach((cell, index) => {
        const td = document.createElement("td");
        td.textContent = cell;
        if (index === 1) td.className = order.side === "BUY" ? "positive" : "negative";
        row.append(td);
      });
      ordersRoot.append(row);
    });
  }

  function renderRisk() {
    const root = els["risk-controls"];
    root.replaceChildren();
    [
      ["maxPositionPct", "Max Position", 5, 30, "%"],
      ["maxDrawdownPct", "Max Drawdown", 5, 30, "%"],
      ["dailyLossPct", "Daily Loss Halt", 1, 10, "%"],
      ["maxSectorPct", "Max Sector Exposure", 15, 60, "%"],
      ["minConfidence", "Min Confidence", 40, 90, ""]
    ].forEach(([key, label, min, max, suffix]) => {
      const item = div("control-item");
      const top = div("control-topline");
      top.append(strong(label));
      top.append(span("meta-text", `${state.risk[key]}${suffix}`));
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(min);
      input.max = String(max);
      input.value = String(state.risk[key]);
      input.addEventListener("input", () => {
        state.risk[key] = Number(input.value);
        saveState();
        render();
      });
      item.append(top, input);
      root.append(item);
    });

    [
      ["paperOnly", "Paper Trading Only"],
      ["allowShort", "Allow Short Sales"]
    ].forEach(([key, label]) => {
      const item = div("control-item");
      const row = div("toggle-row");
      row.append(strong(label));
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = Boolean(state.risk[key]);
      input.addEventListener("change", () => {
        state.risk[key] = input.checked;
        saveState();
        render();
      });
      row.append(input);
      item.append(row);
      root.append(item);
    });

    const complianceRoot = els["compliance-list"];
    complianceRoot.replaceChildren();
    const items = state.lastCompliance.length
      ? state.lastCompliance
      : [check("Guardian", true, "Waiting for first reviewed trade intent")];
    items.slice(0, 18).forEach((item) => {
      const row = div("compliance-item");
      const top = div("risk-topline");
      top.append(strong(item.label));
      top.append(span(item.pass ? "positive" : "negative", item.pass ? "PASS" : "BLOCK"));
      row.append(top);
      row.append(text("p", item.detail));
      complianceRoot.append(row);
    });
  }

  function renderStrategy() {
    const parsedRoot = els["parsed-rules"];
    parsedRoot.replaceChildren();
    const parsed = state.backtest.parsed || parseStrategy(els["strategy-input"].value || "");
    [
      ["Universe", parsed.universe.join(", ")],
      ["Entry", parsed.entrySignal],
      ["Exit", parsed.exitRule],
      ["Position Cap", `${parsed.maxPosition}% per name`]
    ].forEach(([label, value]) => {
      const item = div("rule-pill");
      item.append(strong(label));
      item.append(span("meta-text", value));
      parsedRoot.append(item);
    });

    const metricsRoot = els["backtest-metrics"];
    metricsRoot.replaceChildren();
    const metrics = state.backtest.metrics || defaultBacktestMetrics();
    [
      ["Return", `${metrics.totalReturn}%`],
      ["Sharpe", metrics.sharpe],
      ["Max DD", `${metrics.maxDrawdown}%`],
      ["Win Rate", `${metrics.winRate}%`]
    ].forEach(([label, value]) => {
      const item = div("backtest-card");
      item.append(span("", label));
      item.append(strong(String(value)));
      metricsRoot.append(item);
    });
    els["backtest-status"].textContent = state.backtest.metrics ? `${metrics.trades} trades` : "Ready";
  }

  function renderCharts() {
    drawLineChart(els["equity-chart"], state.equityHistory, {
      stroke: "#1f7a5d",
      fill: "rgba(31, 122, 93, 0.12)",
      label: "Equity"
    });
    const series = state.backtest.series && state.backtest.series.length
      ? state.backtest.series
      : createEmptyBacktest().series;
    drawLineChart(els["backtest-chart"], series, {
      stroke: "#3969a9",
      fill: "rgba(57, 105, 169, 0.12)",
      label: "Backtest"
    });
  }

  function drawLineChart(canvas, series, options) {
    if (!canvas || !series || !series.length) return;
    const ctx = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(320, Math.floor(rect.width || canvas.width));
    const height = Math.max(180, Math.floor(rect.height || canvas.height));
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const padding = { top: 18, right: 18, bottom: 30, left: 58 };
    const min = Math.min(...series);
    const max = Math.max(...series);
    const range = Math.max(1, max - min);
    const plotW = width - padding.left - padding.right;
    const plotH = height - padding.top - padding.bottom;

    ctx.strokeStyle = "#d8dfd8";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 4; i += 1) {
      const y = padding.top + plotH * (i / 3);
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
    }
    ctx.stroke();

    const points = series.map((value, index) => {
      const x = padding.left + (plotW * index) / Math.max(1, series.length - 1);
      const y = padding.top + plotH - ((value - min) / range) * plotH;
      return [x, y];
    });

    ctx.beginPath();
    points.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(points[points.length - 1][0], height - padding.bottom);
    ctx.lineTo(points[0][0], height - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = options.fill;
    ctx.fill();

    ctx.beginPath();
    points.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = options.stroke;
    ctx.lineWidth = 3;
    ctx.stroke();

    const last = series[series.length - 1];
    const first = series[0];
    ctx.fillStyle = "#1f2523";
    ctx.font = "700 12px Inter, system-ui, sans-serif";
    ctx.fillText(options.label, padding.left, 17);
    ctx.fillStyle = "#68736f";
    ctx.font = "12px Inter, system-ui, sans-serif";
    ctx.fillText(formatCurrency(max), 8, padding.top + 4);
    ctx.fillText(formatCurrency(min), 8, height - padding.bottom);
    ctx.fillStyle = last >= first ? "#1f7a5d" : "#b4473e";
    ctx.fillText(`${last >= first ? "+" : ""}${round((last / first - 1) * 100, 2)}%`, width - padding.right - 62, 17);
  }

  function createEmptyBacktest() {
    return {
      parsed: null,
      series: [100000, 100250, 100100, 100850, 101300, 101120, 101900],
      metrics: null
    };
  }

  function defaultBacktestMetrics() {
    return {
      totalReturn: 0,
      sharpe: 0,
      maxDrawdown: 0,
      winRate: 0,
      trades: 0
    };
  }

  function togglePause() {
    state.paused = !state.paused;
    saveState();
    renderHeader();
  }

  function resetDemo() {
    state = createInitialState();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    runAgentCycle({ execute: false, silent: true });
    render();
  }

  function portfolioValue(source) {
    const positionsValue = source.portfolio.positions.reduce((sum, position) => {
      const asset = source.market.assets[position.symbol];
      return sum + (asset ? asset.price * position.qty : 0);
    }, 0);
    return round(source.portfolio.cash + positionsValue, 2);
  }

  function getPosition(symbol) {
    return state.portfolio.positions.find((position) => position.symbol === symbol);
  }

  function currentDrawdown(source) {
    const history = source.equityHistory.length ? source.equityHistory : [portfolioValue(source)];
    const peak = Math.max(...history);
    const latest = history[history.length - 1];
    return peak ? round((peak - latest) / peak * 100, 2) : 0;
  }

  function dailyChangePct(source) {
    const history = source.equityHistory;
    if (history.length < 2) return 0;
    const latest = history[history.length - 1];
    const previous = history[Math.max(0, history.length - 12)];
    return round((latest / previous - 1) * 100, 2);
  }

  function estimateSharpe(history) {
    if (history.length < 5) return 0;
    const returns = [];
    for (let i = 1; i < history.length; i += 1) {
      returns.push(history[i] / history[i - 1] - 1);
    }
    return calculateSharpeFromReturns(returns);
  }

  function calculateSharpeFromReturns(returns) {
    if (!returns.length) return 0;
    const avg = returns.reduce((sum, item) => sum + item, 0) / returns.length;
    const variance = returns.reduce((sum, item) => sum + Math.pow(item - avg, 2), 0) / returns.length;
    const stdev = Math.sqrt(variance);
    if (!stdev) return 0;
    return round(avg / stdev * Math.sqrt(252), 2);
  }

  function largestPositionPct(source) {
    const value = portfolioValue(source);
    if (!value) return 0;
    const largest = source.portfolio.positions.reduce((max, position) => {
      const asset = source.market.assets[position.symbol];
      return Math.max(max, asset.price * position.qty);
    }, 0);
    return round(largest / value * 100, 2);
  }

  function largestSectorPct(source) {
    const value = portfolioValue(source);
    const sectors = new Map();
    source.portfolio.positions.forEach((position) => {
      const asset = source.market.assets[position.symbol];
      sectors.set(asset.sector, (sectors.get(asset.sector) || 0) + asset.price * position.qty);
    });
    return round(Math.max(0, ...sectors.values()) / value * 100, 2);
  }

  function projectedSectorPct(sector, symbol, qty, price) {
    const value = portfolioValue(state);
    let sectorValue = 0;
    state.portfolio.positions.forEach((position) => {
      const asset = state.market.assets[position.symbol];
      sectorValue += asset.sector === sector ? asset.price * position.qty : 0;
    });
    if (!getPosition(symbol)) {
      sectorValue += qty * price;
    } else {
      sectorValue += qty * price;
    }
    return sectorValue / value * 100;
  }

  function pctChange(latest, previous) {
    return previous ? latest / previous - 1 : 0;
  }

  function realizedVol(history) {
    if (history.length < 4) return 0;
    const slice = history.slice(-22);
    const returns = [];
    for (let i = 1; i < slice.length; i += 1) {
      returns.push(slice[i] / slice[i - 1] - 1);
    }
    const avg = returns.reduce((sum, value) => sum + value, 0) / returns.length;
    const variance = returns.reduce((sum, value) => sum + Math.pow(value - avg, 2), 0) / returns.length;
    return Math.sqrt(variance) * Math.sqrt(252) * 100;
  }

  function flattenCompliance(validations) {
    if (!validations.length) {
      return [check("No candidate", true, "No proposed trade required guardrail enforcement")];
    }
    return validations.flatMap((validation) => {
      return validation.checks.map((item) => ({
        ...item,
        label: `${validation.symbol} - ${item.label}`
      }));
    });
  }

  function appendDecision(decision) {
    state.decisions.unshift({
      ...decision,
      time: new Date().toISOString()
    });
    state.decisions = state.decisions.slice(0, 80);
  }

  function buildDecisionDetail(candidates, validations, fills) {
    if (fills.length) {
      return fills.map((fill) => `${fill.side} ${fill.qty} ${fill.symbol} at ${formatCurrency(fill.price)}`).join("; ");
    }
    if (validations.length) {
      return validations.map((item) => `${item.symbol} ${item.action}: ${item.reason}`).join("; ");
    }
    if (candidates.length) {
      return candidates.map((item) => `${item.symbol} ${item.action} scored ${item.confidence}`).join("; ");
    }
    return "All symbols held below execution threshold.";
  }

  function agentStep(key, output, detail) {
    const blueprint = AGENT_BLUEPRINT.find((agent) => agent.key === key);
    return {
      key,
      title: blueprint ? blueprint.title : key,
      output,
      detail
    };
  }

  function check(label, pass, detail) {
    return { label, pass, detail };
  }

  function firstNumber(match, fallback) {
    if (!match) return fallback;
    const value = match.slice(1).find(Boolean);
    return value ? Number(value) : fallback;
  }

  function div(className) {
    const node = document.createElement("div");
    if (className) node.className = className;
    return node;
  }

  function span(className, value) {
    const node = document.createElement("span");
    if (className) node.className = className;
    node.textContent = value;
    return node;
  }

  function strong(value) {
    const node = document.createElement("strong");
    node.textContent = value;
    return node;
  }

  function text(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  }

  function progress(name, value) {
    const track = div(`${name}-track`);
    const fill = div(`${name}-fill`);
    fill.style.width = `${clamp(value, 0, 100)}%`;
    track.append(fill);
    return track;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function round(value, decimals) {
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: value >= 1000 ? 0 : 2
    }).format(value);
  }

  function formatPct(value) {
    return `${round(value, 2).toFixed(2)}%`;
  }

  function seededRandom(seed) {
    let value = seed >>> 0;
    return function next() {
      value += 0x6D2B79F5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(value) {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }
})();
