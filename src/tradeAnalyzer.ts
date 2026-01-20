/**
 * TRADE ANALYZER - Finds all winning trade opportunities
 *
 * This module scans through the price data and identifies every possible
 * trade entry point, determining whether each would result in a win or loss.
 *
 * Since we have "perfect foresight" (we know all future prices), we can
 * look ahead and see exactly what will happen for any trade we enter.
 */

import { Asset, Candle, Direction, TradeOpportunity, TradeOutcome } from './types';

// =============================================================================
// CORE ANALYSIS FUNCTIONS
// =============================================================================

/**
 * Calculate the Take Profit price for a trade.
 *
 * For LONG trades: TP is ABOVE entry (we profit when price goes UP)
 * For SHORT trades: TP is BELOW entry (we profit when price goes DOWN)
 *
 * @param entryPrice - The price we enter the trade at
 * @param direction - LONG or SHORT
 * @param tpSlPercent - The percentage for TP/SL (e.g., 5 for 5%)
 * @returns The price at which Take Profit triggers
 */
function calculateTpPrice(entryPrice: number, direction: Direction, tpSlPercent: number): number {
  if (direction === 'LONG') {
    // LONG: We win when price goes UP by tpSlPercent%
    return entryPrice * (1 + tpSlPercent / 100);
  } else {
    // SHORT: We win when price goes DOWN by tpSlPercent%
    return entryPrice * (1 - tpSlPercent / 100);
  }
}

/**
 * Calculate the Stop Loss price for a trade.
 *
 * For LONG trades: SL is BELOW entry (we lose when price goes DOWN)
 * For SHORT trades: SL is ABOVE entry (we lose when price goes UP)
 *
 * @param entryPrice - The price we enter the trade at
 * @param direction - LONG or SHORT
 * @param tpSlPercent - The percentage for TP/SL (e.g., 5 for 5%)
 * @returns The price at which Stop Loss triggers
 */
function calculateSlPrice(entryPrice: number, direction: Direction, tpSlPercent: number): number {
  if (direction === 'LONG') {
    // LONG: We lose when price goes DOWN by tpSlPercent%
    return entryPrice * (1 - tpSlPercent / 100);
  } else {
    // SHORT: We lose when price goes UP by tpSlPercent%
    return entryPrice * (1 + tpSlPercent / 100);
  }
}

/**
 * Check if TP or SL is hit within a single candle.
 *
 * This is tricky because a candle only tells us the HIGH and LOW prices,
 * not the ORDER in which they occurred. So if both TP and SL prices fall
 * within the candle's range, we can't know which was hit first.
 *
 * @param candle - The candle to check
 * @param direction - Trade direction
 * @param tpPrice - Take Profit price
 * @param slPrice - Stop Loss price
 * @returns The outcome: TP_HIT, SL_HIT, NONE, or AMBIGUOUS
 */
function checkCandleForTpSl(
  candle: Candle,
  direction: Direction,
  tpPrice: number,
  slPrice: number
): TradeOutcome {
  let hitTp: boolean;
  let hitSl: boolean;

  if (direction === 'LONG') {
    // LONG: TP is above entry, SL is below entry
    // TP hits if price went HIGH enough
    // SL hits if price went LOW enough
    hitTp = candle.high >= tpPrice;
    hitSl = candle.low <= slPrice;
  } else {
    // SHORT: TP is below entry, SL is above entry
    // TP hits if price went LOW enough
    // SL hits if price went HIGH enough
    hitTp = candle.low <= tpPrice;
    hitSl = candle.high >= slPrice;
  }

  // Determine outcome
  if (hitTp && hitSl) {
    // Both prices were reached in this candle - we can't tell which first
    return 'AMBIGUOUS';
  } else if (hitTp) {
    return 'TP_HIT';
  } else if (hitSl) {
    return 'SL_HIT';
  } else {
    return 'NONE';
  }
}

/**
 * Analyze a potential trade starting at a specific candle.
 *
 * This function looks forward through future candles to determine:
 * 1. Does this trade hit TP or SL first?
 * 2. At which candle does it exit?
 *
 * @param candles - Array of all candles for the day
 * @param entryIndex - The index of the candle where we enter
 * @param direction - LONG or SHORT
 * @param tpSlPercent - The TP/SL percentage
 * @returns Trade outcome info, or null if the trade doesn't close within the day
 */
function analyzeTradeFromEntry(
  candles: Candle[],
  entryIndex: number,
  direction: Direction,
  tpSlPercent: number
): { exitIndex: number; outcome: 'WIN' | 'LOSE'; exitPrice: number } | null {
  // Entry price is the CLOSE of the entry candle (we enter at end of minute)
  const entryPrice = candles[entryIndex].close;

  // Calculate our TP and SL prices
  const tpPrice = calculateTpPrice(entryPrice, direction, tpSlPercent);
  const slPrice = calculateSlPrice(entryPrice, direction, tpSlPercent);

  // Scan forward through future candles
  for (let i = entryIndex + 1; i < candles.length; i++) {
    const candle = candles[i];
    const result = checkCandleForTpSl(candle, direction, tpPrice, slPrice);

    switch (result) {
      case 'TP_HIT':
        // We win!
        return { exitIndex: i, outcome: 'WIN', exitPrice: tpPrice };

      case 'SL_HIT':
        // We lose
        return { exitIndex: i, outcome: 'LOSE', exitPrice: slPrice };

      case 'AMBIGUOUS':
        // Can't determine - skip this trade (return null to indicate unusable)
        return null;

      case 'NONE':
        // Trade still open, continue to next candle
        break;
    }
  }

  // Trade never closed within the day - unusable
  return null;
}

// =============================================================================
// MAIN EXPORT FUNCTIONS
// =============================================================================

/**
 * Find all WINNING trade opportunities for a single asset.
 *
 * This scans through every possible entry point and keeps only the trades
 * where we know for certain that TP gets hit before SL.
 *
 * @param candles - Array of candles for this asset
 * @param asset - Which asset (for labeling)
 * @param tpSlPercent - The TP/SL percentage to use
 * @returns Array of winning trade opportunities
 */
export function findWinningTrades(
  candles: Candle[],
  asset: Asset,
  tpSlPercent: number
): TradeOpportunity[] {
  const opportunities: TradeOpportunity[] = [];

  // For each possible entry point (except the last few candles - need room for exit)
  for (let entryIndex = 0; entryIndex < candles.length - 1; entryIndex++) {
    const entryPrice = candles[entryIndex].close;

    // Try LONG direction
    const longResult = analyzeTradeFromEntry(candles, entryIndex, 'LONG', tpSlPercent);
    if (longResult && longResult.outcome === 'WIN') {
      opportunities.push({
        asset,
        direction: 'LONG',
        entryMinuteIndex: entryIndex,
        entryPrice,
        exitMinuteIndex: longResult.exitIndex,
        exitPrice: longResult.exitPrice,
        outcome: 'WIN',
      });
    }

    // Try SHORT direction
    const shortResult = analyzeTradeFromEntry(candles, entryIndex, 'SHORT', tpSlPercent);
    if (shortResult && shortResult.outcome === 'WIN') {
      opportunities.push({
        asset,
        direction: 'SHORT',
        entryMinuteIndex: entryIndex,
        entryPrice,
        exitMinuteIndex: shortResult.exitIndex,
        exitPrice: shortResult.exitPrice,
        outcome: 'WIN',
      });
    }
  }

  return opportunities;
}

/**
 * Find all winning trades across all three assets.
 *
 * @param dayCandles - Object containing candle arrays for each asset
 * @param tpSlPercent - The TP/SL percentage to use
 * @returns Object with winning trades for each asset
 */
export function findAllWinningTrades(
  dayCandles: { BTCUSDT: Candle[]; ETHUSDT: Candle[]; BNBUSDT: Candle[] },
  tpSlPercent: number
): { BTCUSDT: TradeOpportunity[]; ETHUSDT: TradeOpportunity[]; BNBUSDT: TradeOpportunity[] } {
  console.log(`  Analyzing trades with ${tpSlPercent}% TP/SL...`);

  const btcTrades = findWinningTrades(dayCandles.BTCUSDT, 'BTCUSDT', tpSlPercent);
  const ethTrades = findWinningTrades(dayCandles.ETHUSDT, 'ETHUSDT', tpSlPercent);
  const bnbTrades = findWinningTrades(dayCandles.BNBUSDT, 'BNBUSDT', tpSlPercent);

  console.log(`    BTC winning trades: ${btcTrades.length}`);
  console.log(`    ETH winning trades: ${ethTrades.length}`);
  console.log(`    BNB winning trades: ${bnbTrades.length}`);

  return {
    BTCUSDT: btcTrades,
    ETHUSDT: ethTrades,
    BNBUSDT: bnbTrades,
  };
}

/**
 * Get statistics about trade opportunities.
 *
 * Useful for understanding the data and debugging.
 */
export function getTradeStats(opportunities: TradeOpportunity[]): {
  total: number;
  avgDurationMinutes: number;
  shortestTrade: number;
  longestTrade: number;
} {
  if (opportunities.length === 0) {
    return { total: 0, avgDurationMinutes: 0, shortestTrade: 0, longestTrade: 0 };
  }

  const durations = opportunities.map((t) => t.exitMinuteIndex - t.entryMinuteIndex);
  const total = opportunities.length;
  const avgDurationMinutes = durations.reduce((a, b) => a + b, 0) / total;
  const shortestTrade = Math.min(...durations);
  const longestTrade = Math.max(...durations);

  return { total, avgDurationMinutes, shortestTrade, longestTrade };
}
