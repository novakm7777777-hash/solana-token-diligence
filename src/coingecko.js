// CoinGecko API integration.
// Live mode uses the Onchain API (network "solana") for token info and pools,
// plus the classic Coins API contract endpoint when the token is listed.
// Every returned figure keeps its source so the dashboard can attribute it.
import { config } from './config.js';
import { getMintRiskData } from './solana.js';
import { getSample } from './sampleData.js';

const NETWORK = 'solana';

async function cg(path) {
  const res = await fetch(`${config.coingeckoApiBase}${path}`, {
    headers: {
      accept: 'application/json',
      // Paid (Analyst/Pro) keys use x-cg-pro-api-key on pro-api.coingecko.com;
      // free Demo keys use x-cg-demo-api-key on api.coingecko.com. Pick by base.
      [config.coingeckoApiBase.includes('pro-api') ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key']:
        config.coingeckoApiKey,
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`CoinGecko API ${res.status} on ${path}: ${text.slice(0, 160)}`);
  }
  return res.json();
}

function daysSince(iso) {
  if (!iso) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
}

/**
 * Build the unified token record for a Solana mint address.
 * Shape matches the demo samples in sampleData.js exactly.
 */
export async function getTokenData(address) {
  if (config.demoMode) {
    const sample = getSample(address);
    if (!sample) {
      throw new Error(
        `Demo mode: no sample token for "${address}". Use one of the sample addresses, or set COINGECKO_API_KEY for live data.`
      );
    }
    return { ...sample, mode: 'demo' };
  }

  // --- CoinGecko Onchain API: token info ---
  const infoRes = await cg(`/onchain/networks/${NETWORK}/tokens/${address}`);
  const attrs = infoRes?.data?.attributes;
  if (!attrs) throw new Error(`CoinGecko has no onchain data for ${address}`);

  // --- CoinGecko Onchain API: pools (top pool + age from earliest pool) ---
  let topPool = null;
  let ageDays = null;
  try {
    const poolsRes = await cg(`/onchain/networks/${NETWORK}/tokens/${address}/pools?page=1`);
    const pools = poolsRes?.data || [];
    if (pools.length) {
      const top = pools[0].attributes;
      topPool = {
        name: top.name,
        dex: pools[0].relationships?.dex?.data?.id || 'unknown',
        reserveUsd: Number(top.reserve_in_usd || 0),
      };
      const created = pools.map((p) => p.attributes.pool_created_at).filter(Boolean).sort();
      ageDays = daysSince(created[0]);
    }
  } catch {
    // Pools are an enhancement; token info alone still yields a report.
  }

  // --- Solana RPC: mint authorities + holder concentration (live onchain) ---
  const solana = await getMintRiskData(address);

  return {
    address,
    name: attrs.name,
    symbol: attrs.symbol,
    imageUrl: attrs.image_url || '',
    coingeckoCoinId: attrs.coingecko_coin_id || null,
    priceUsd: Number(attrs.price_usd || 0),
    fdvUsd: attrs.fdv_usd ? Number(attrs.fdv_usd) : null,
    marketCapUsd: attrs.market_cap_usd ? Number(attrs.market_cap_usd) : null,
    volume24hUsd: Number(attrs.volume_usd?.h24 || 0),
    reserveUsd: Number(attrs.total_reserve_in_usd || 0),
    priceChange24hPct: Number(attrs.price_change_percentage?.h24 || 0),
    ageDays,
    holderCount: attrs.holders?.count ?? null,
    topPool,
    closes: [], // Live OHLCV chart series is a planned enhancement; see README roadmap.
    solana,
    mode: 'live',
  };
}
