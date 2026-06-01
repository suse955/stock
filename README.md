# AlphaAgent AI MVP

This project implements a runnable local MVP based on `AlphaAgent_AI_PRD_v1.0.docx`.

The current build is a static browser application. It does not place real trades, connect to live brokers, or provide investment advice. It models the PRD's core product loop with simulated market data and paper execution.

## What is implemented

- Mission Control dashboard with portfolio value, Sharpe estimate, drawdown, latency, equity curve, signals, risk status, and allocation.
- Multi-agent workflow covering data ingestion, market intelligence, signal generation, master orchestration, risk validation, paper execution, and learning loop.
- Natural language strategy builder that parses plain English rules into a structured strategy and runs a synthetic backtest preview.
- Portfolio view with positions, cash, mark-to-market P/L, and paper order history.
- Risk Guard settings for position size, drawdown, daily loss halt, sector concentration, confidence threshold, short-sale blocking, and paper-only mode.
- Local persistence through `localStorage`.

## Run

Open `index.html` in a browser.

No package install, build step, API key, or server is required.

## Architecture boundary

The app is intentionally split so production services can replace the simulated parts later:

- Market simulator -> real market data adapters such as Polygon, IEX, Databento, or broker feeds.
- Signal engine -> quantitative strategies and model-serving endpoints.
- Market intel -> news, filings, transcripts, and vector search.
- Risk guardian -> compliance-grade pre-trade checks and audit records.
- Paper executor -> broker adapters for Alpaca, IBKR, or FIX.
- Local storage -> authenticated backend with portfolio, order, and audit databases.

Before any live trading work, the system needs compliance review, broker sandbox integration, market data licensing, account permissioning, secure secret management, production observability, and legal disclaimers appropriate to the operating jurisdiction.
