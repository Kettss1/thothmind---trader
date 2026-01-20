/**
 * TRADE ANALYZER - Finds all winning trade opportunities
 *
 * This module scans through the price data and identifies every possible
 * trade entry point, determining whether each would result in a win or loss.
 *
 * Since we have "perfect foresight" (we know all future prices), we can
 * look ahead and see exactly what will happen for any trade we enter.
 */
import { Asset, Candle, TradeOpportunity } from './types';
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
export declare function findWinningTrades(candles: Candle[], asset: Asset, tpSlPercent: number): TradeOpportunity[];
/**
 * Find all winning trades across all three assets.
 *
 * @param dayCandles - Object containing candle arrays for each asset
 * @param tpSlPercent - The TP/SL percentage to use
 * @returns Object with winning trades for each asset
 */
export declare function findAllWinningTrades(dayCandles: {
    BTCUSDT: Candle[];
    ETHUSDT: Candle[];
    BNBUSDT: Candle[];
}, tpSlPercent: number): {
    BTCUSDT: TradeOpportunity[];
    ETHUSDT: TradeOpportunity[];
    BNBUSDT: TradeOpportunity[];
};
/**
 * Get statistics about trade opportunities.
 *
 * Useful for understanding the data and debugging.
 */
export declare function getTradeStats(opportunities: TradeOpportunity[]): {
    total: number;
    avgDurationMinutes: number;
    shortestTrade: number;
    longestTrade: number;
};
