/**
 * OPTIMIZER - Finds the optimal sequence of trades to maximize profit
 *
 * The key insight: Sequential trades compound better than parallel trades.
 * - Sequential: $100 -> $200 -> $400 (each trade doubles full capital)
 * - Parallel: $100 split 50/50 -> $100 + $100 = $200 (half the growth)
 *
 * However, if two trades MUST overlap (no way to do them sequentially),
 * it's better to do both in parallel than to skip one entirely.
 *
 * Strategy:
 * 1. For each asset, find the maximum number of non-overlapping trades
 *    (classic "Activity Selection Problem" - greedy algorithm)
 * 2. Merge selected trades across all assets
 * 3. When trades from different assets overlap, run them in parallel
 */
import { TradeOpportunity, Leverage } from './types';
/**
 * A trade that's been selected for execution, with timing info.
 */
export interface SelectedTrade {
    trade: TradeOpportunity;
    /** Duration in minutes (exit - entry) */
    duration: number;
}
/**
 * The optimized trade plan for a day.
 */
export interface TradePlan {
    /** All trades we'll execute, in chronological order by entry time */
    trades: TradeOpportunity[];
    /** Maximum number of trades that will be open simultaneously */
    maxConcurrentTrades: number;
    /** Total number of trades */
    totalTrades: number;
}
/**
 * Find the maximum number of non-overlapping trades for a single asset.
 *
 * This is the classic "Activity Selection Problem" solved with a greedy algorithm:
 * 1. Sort trades by END time (exit minute)
 * 2. Always pick the trade that ends earliest
 * 3. Skip any trades that overlap with the one we just picked
 *
 * Why sort by END time? Because picking the earliest-ending trade leaves
 * the most room for future trades.
 *
 * Time complexity: O(n log n) for sorting, O(n) for selection
 *
 * @param trades - Array of winning trades for one asset
 * @returns Array of non-overlapping trades (maximum possible)
 */
export declare function selectNonOverlappingTrades(trades: TradeOpportunity[]): TradeOpportunity[];
/**
 * Alternative: Find trades using "earliest start time" with shortest duration tiebreaker.
 *
 * This might yield different results - we can compare strategies.
 */
export declare function selectTradesEarliestStart(trades: TradeOpportunity[]): TradeOpportunity[];
/**
 * Create an optimized trade plan across all three assets.
 *
 * Strategy:
 * 1. For each asset, select max non-overlapping trades
 * 2. Merge all selected trades into one list
 * 3. Sort by entry time for chronological execution
 *
 * This allows parallel trades across different assets while ensuring
 * no overlap within the same asset.
 *
 * @param allTrades - Winning trades for each asset
 * @returns Optimized trade plan
 */
export declare function createTradePlan(allTrades: {
    BTCUSDT: TradeOpportunity[];
    ETHUSDT: TradeOpportunity[];
    BNBUSDT: TradeOpportunity[];
}): TradePlan;
/**
 * Calculate the profit multiplier for a single winning trade.
 *
 * Formula: 1 + (leverage * tpSlPercent / 100)
 *
 * Examples:
 * - 20x leverage, 5% TP: 1 + (20 * 5 / 100) = 1 + 1.0 = 2.0 (double your money)
 * - 10x leverage, 10% TP: 1 + (10 * 10 / 100) = 1 + 1.0 = 2.0 (double your money)
 * - 5x leverage, 5% TP: 1 + (5 * 5 / 100) = 1 + 0.25 = 1.25 (25% profit)
 *
 * @param leverage - The leverage multiplier
 * @param tpSlPercent - The TP/SL percentage
 * @returns The multiplier to apply to allocated capital
 */
export declare function calculateWinMultiplier(leverage: Leverage, tpSlPercent: number): number;
/**
 * Estimate the maximum possible balance from a trade plan.
 *
 * This is a simplified estimate assuming:
 * - All trades are sequential (no parallel trades)
 * - Full capital allocated to each trade
 *
 * Actual results may differ if trades overlap and capital is split.
 *
 * @param plan - The trade plan
 * @param initialBalance - Starting balance
 * @param leverage - Leverage to use
 * @param tpSlPercent - TP/SL percentage
 * @returns Estimated final balance
 */
export declare function estimateMaxBalance(plan: TradePlan, initialBalance: number, leverage: Leverage, tpSlPercent: number): number;
/**
 * Check how many sequential trades are needed to reach $1M from $10k.
 *
 * Solves: 10000 * multiplier^n >= 1000000
 *         multiplier^n >= 100
 *         n >= log(100) / log(multiplier)
 */
export declare function tradesNeededForMillion(leverage: Leverage, tpSlPercent: number): number;
/**
 * All leverage options to try.
 */
export declare const LEVERAGE_OPTIONS: Leverage[];
/**
 * TP/SL percentages to try (positive integers as required by problem).
 *
 * Lower percentages = more frequent trades but smaller profit per trade
 * Higher percentages = fewer trades but larger profit per trade
 *
 * We'll try a range and see what works best.
 */
export declare const TP_SL_OPTIONS: number[];
/**
 * Find the best configuration for a given day's data.
 *
 * Tries all combinations of leverage and TP/SL percentage,
 * returns the one that yields the highest estimated profit.
 */
export declare function findBestConfig(allTrades: {
    BTCUSDT: TradeOpportunity[];
    ETHUSDT: TradeOpportunity[];
    BNBUSDT: TradeOpportunity[];
}, findWinningTradesFn: (candles: {
    BTCUSDT: any[];
    ETHUSDT: any[];
    BNBUSDT: any[];
}, tpSlPercent: number) => {
    BTCUSDT: TradeOpportunity[];
    ETHUSDT: TradeOpportunity[];
    BNBUSDT: TradeOpportunity[];
}, dayCandles: {
    BTCUSDT: any[];
    ETHUSDT: any[];
    BNBUSDT: any[];
}): {
    leverage: Leverage;
    tpSlPercent: number;
    estimatedBalance: number;
    plan: TradePlan;
} | null;
