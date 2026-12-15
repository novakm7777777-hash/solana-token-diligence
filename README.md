# Solana Token Diligence

**Paste any Solana token mint address → get a transparent 0–100 due-diligence score, where every factor shows its evidence and its data source.**

Built for the CoinGecko × Superteam **Long Tail** hackathon — **Analytics, Data & Media** track. New project, built from scratch during the hackathon (from 1 Dec).

## Screenshots

Demo mode (fictional sample tokens, labelled DEMO in the UI):

| Home | Healthy-token report (92 / Low) | Risky-token report (20 / Extreme) |
|---|---|---|
Screenshots are included in the hackathon submission materials.

## The problem

Every day, thousands of new Solana tokens launch. Retail users deciding whether a token is safe have to stitch together five different websites: a chart site for liquidity, an explorer for mint authority, another for holder concentration — and most never check the two things that actually rug people: **live mint authority** and **top-holder concentration**. This tool answers "should I trust this token?" in one page, in about two seconds, with receipts: no black-box score, every number names where it came from.

## What it does

Enter a Solana mint address and the dashboard produces a report with:

- **Overall score (0–100) and risk level** (Low / Moderate / High / Extreme)
- **Red-flag alerts** — e.g. "Mint authority is still active", "Top holder controls 38% of supply", "Token is only ~3 days old"
- **Five scored factors**, each with its raw evidence and source:
  1. **Liquidity depth** (25) — total DEX reserve in USD, log-scaled
  2. **Holder concentration** (25) — top-1 / top-10 share of supply
  3. **Mint & freeze authority** (20) — revoked = safe, active = flagged
  4. **Market maturity** (15) — market cap / FDV and token age
  5. **Trading health** (15) — 24h turnover vs. market cap, with an extreme-move penalty

## How CoinGecko API is used

CoinGecko is the market-data core of the product (Onchain API, network `solana`):

| Data | Endpoint |
|---|---|
| Price, FDV, market cap, 24h volume, 24h change, total DEX reserve, holder count | `GET /onchain/networks/solana/tokens/{address}` |
| Top pool (name, DEX, reserve) and token age from the earliest pool's creation time | `GET /onchain/networks/solana/tokens/{address}/pools` |

Implementation: `src/coingecko.js`. The API key is read from the environment (`COINGECKO_API_KEY`) and never committed (see `.env.example`). Both key types work: a paid Analyst/Pro key is sent as `x-cg-pro-api-key` to `pro-api.coingecko.com`, and a free Demo key as `x-cg-demo-api-key` to `api.coingecko.com` — the client picks the header from `COINGECKO_API_BASE` automatically. All figures shown in the UI are attributed to the CoinGecko API, per the CoinGecko attribution guide.

## How Solana is used

The risk factors that market data can't answer are read **directly from the Solana blockchain** via JSON-RPC (`src/solana.js`, no SDK, works with any RPC endpoint):

| Data | RPC method |
|---|---|
| Mint authority, freeze authority, supply, decimals | `getAccountInfo` (jsonParsed encoding) |
| Largest holder accounts → top-1 / top-10 supply share | `getTokenLargestAccounts` |

This is a meaningful onchain integration: two of the five scoring factors (45 of 100 points) come from live Solana state, not from any aggregator. If the largest-accounts call is unavailable for a mint, the factor degrades gracefully to a neutral score and says so, rather than inventing a number.

## Quick start

Requirements: Node.js ≥ 18 (uses only the standard library — **zero dependencies**, nothing to install).

```bash
# 1. (Optional) configure keys
cp .env.example .env   # then fill in COINGECKO_API_KEY

# 2. Run
npm start              # live mode when a key is set
npm run demo           # demo mode: built-in sample data, no key needed

# 3. Open
# http://localhost:8787
```

Or query the JSON API directly:

```bash
curl "http://localhost:8787/api/report?address=<SOLANA_MINT_ADDRESS>"
curl "http://localhost:8787/api/samples"   # demo-mode sample addresses
```

### Demo mode

With no `COINGECKO_API_KEY` configured (or `DEMO_MODE=1`), the app runs on two built-in **fictional** sample tokens (clearly labelled DEMO in the UI) whose data mirrors the live response shapes, so the full scoring and UI pipeline can be tried — and judged — without a key:

- `PawCoin (PAW)` — a mature, liquid token: scores **92 / Low risk**
- `MoonRocket (MROCK)` — a 3-day-old token with live mint authority and 81% top-10 concentration: scores **20 / Extreme risk**

## Project structure

```
src/
  config.js      env + .env loading (key stays out of the repo)
  coingecko.js   CoinGecko Onchain API client + response normalization
  solana.js      Solana JSON-RPC client (mint state, largest accounts)
  scoring.js     transparent scoring engine (factors, flags, sources)
  sampleData.js  fictional demo tokens (demo mode only)
  server.js      zero-dependency HTTP server (UI + /api/report)
public/
  index.html     single-file dashboard (score, flags, factor table, sparkline)
```

## Validation log (3 Dec)

- `npm run check` — all modules pass `node --check`.
- Demo mode: `/api/health` → `{ok:true, mode:"demo"}`; `/api/report` for PAW → **92, Low risk, 0 flags**; for MROCK → **20, Extreme risk** with thin-liquidity, concentration, mint/freeze-authority and age flags.
- Live Solana RPC (public mainnet endpoint): BONK mint returned real data — decimals 5, supply ≈ 87.99T, mint & freeze authorities both revoked. Note: `getTokenLargestAccounts` is not available for every mint on the free public RPC; the engine then scores concentration as neutral and discloses it. A production RPC endpoint (or CoinGecko's holder distribution) removes that gap.
- Live CoinGecko mode activates automatically once `COINGECKO_API_KEY` is set.
- Live retest (15 Dec, free Demo key): `GET /ping` → 200; `GET /onchain/networks/solana/tokens/{BONK}` and `.../pools?page=1` → 200 with real price/FDV/volume/reserve; same for WIF — the exact endpoints this product calls.

## Roadmap

- Live OHLCV sparkline from CoinGecko pool OHLCV (demo mode already renders the chart).
- Holder distribution from CoinGecko token-info as a second source for concentration.
- Watchlist + daily digest ("which of your tokens changed risk level today?").
- Shareable report links for writers/researchers (Analytics track: insight people can cite).

## Notes

- Scores are research heuristics, **not financial advice**.
- Demo-mode tokens are fictional and labelled as such; no demo figure is presented as real market data.
