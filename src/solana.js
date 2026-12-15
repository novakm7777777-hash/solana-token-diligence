// Solana integration: reads SPL mint state and holder concentration directly
// from a Solana JSON-RPC endpoint. No SDK, no key required for the public RPC.
import { config } from './config.js';

let rpcId = 0;
async function rpc(method, params) {
  const res = await fetch(config.solanaRpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
  });
  if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status}`);
  const body = await res.json();
  if (body.error) throw new Error(`Solana RPC ${method}: ${body.error.message}`);
  return body.result;
}

/**
 * Fetch mint authorities, supply and top-holder concentration for an SPL mint.
 * Returns { decimals, supplyUi, mintAuthority, freezeAuthority, top1SharePct, top10SharePct }
 */
export async function getMintRiskData(mintAddress) {
  const info = await rpc('getAccountInfo', [mintAddress, { encoding: 'jsonParsed' }]);
  const parsed = info?.value?.data?.parsed?.info;
  if (!parsed || info?.value?.data?.parsed?.type !== 'mint') {
    throw new Error(`${mintAddress} is not an SPL token mint`);
  }
  const decimals = parsed.decimals;
  const supplyUi = Number(parsed.supply) / 10 ** decimals;

  let top1SharePct = null;
  let top10SharePct = null;
  try {
    const largest = await rpc('getTokenLargestAccounts', [mintAddress]);
    const amounts = (largest?.value || []).map((a) => Number(a.uiAmount || 0));
    if (supplyUi > 0 && amounts.length) {
      top1SharePct = (amounts[0] / supplyUi) * 100;
      top10SharePct = (amounts.slice(0, 10).reduce((a, b) => a + b, 0) / supplyUi) * 100;
    }
  } catch {
    // Largest-accounts can fail for some mints (e.g. Token-2022 quirks); concentration
    // is then reported as unknown rather than guessed.
  }

  return {
    decimals,
    supplyUi,
    mintAuthority: parsed.mintAuthority ?? null,
    freezeAuthority: parsed.freezeAuthority ?? null,
    top1SharePct,
    top10SharePct,
  };
}
