export const BATCH_RATE_USD_PER_HOUR = 0.10;
export const STREAMING_RATE_USD_PER_HOUR = 0.20;

export function durationToCostTicks(durationSec: number, mode: 'streaming' | 'batch'): number {
  const rate = mode === 'streaming' ? STREAMING_RATE_USD_PER_HOUR : BATCH_RATE_USD_PER_HOUR;
  const hours = durationSec / 3600;
  const usd = hours * rate;
  return Math.round(usd * 1e10);
}

export function extractCostTicks(response: unknown): number | undefined {
  if (typeof response !== 'object' || response === null || !('usage' in response)) {
    return undefined;
  }

  const usage = response.usage;
  if (typeof usage !== 'object' || usage === null || !('cost_in_usd_ticks' in usage)) {
    return undefined;
  }

  const ticks = usage.cost_in_usd_ticks;
  if (typeof ticks === 'number') {
    return ticks;
  }
  return undefined;
}
