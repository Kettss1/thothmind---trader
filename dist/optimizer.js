"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.TP_SL_OPTIONS = exports.LEVERAGE_OPTIONS = void 0;
exports.selectNonOverlappingTrades = selectNonOverlappingTrades;
exports.selectTradesEarliestStart = selectTradesEarliestStart;
exports.createTradePlan = createTradePlan;
exports.calculateWinMultiplier = calculateWinMultiplier;
exports.estimateMaxBalance = estimateMaxBalance;
exports.tradesNeededForMillion = tradesNeededForMillion;
exports.findBestConfig = findBestConfig;
// =============================================================================
// INTERVAL SCHEDULING ALGORITHM
// =============================================================================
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
function selectNonOverlappingTrades(trades) {
    if (trades.length === 0)
        return [];
    // Sort by exit time (ascending)
    const sorted = [...trades].sort((a, b) => a.exitMinuteIndex - b.exitMinuteIndex);
    const selected = [];
    let lastExitTime = -1; // Track when the last selected trade ends
    for (const trade of sorted) {
        // Can we take this trade? Only if it starts after our last trade ended
        if (trade.entryMinuteIndex >= lastExitTime) {
            selected.push(trade);
            lastExitTime = trade.exitMinuteIndex;
        }
    }
    return selected;
}
/**
 * Alternative: Find trades using "earliest start time" with shortest duration tiebreaker.
 *
 * This might yield different results - we can compare strategies.
 */
function selectTradesEarliestStart(trades) {
    if (trades.length === 0)
        return [];
    // Sort by entry time, then by duration (shorter is better)
    const sorted = [...trades].sort((a, b) => {
        if (a.entryMinuteIndex !== b.entryMinuteIndex) {
            return a.entryMinuteIndex - b.entryMinuteIndex;
        }
        const durationA = a.exitMinuteIndex - a.entryMinuteIndex;
        const durationB = b.exitMinuteIndex - b.entryMinuteIndex;
        return durationA - durationB;
    });
    const selected = [];
    let lastExitTime = -1;
    for (const trade of sorted) {
        if (trade.entryMinuteIndex >= lastExitTime) {
            selected.push(trade);
            lastExitTime = trade.exitMinuteIndex;
        }
    }
    return selected;
}
// =============================================================================
// MULTI-ASSET OPTIMIZATION
// =============================================================================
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
function createTradePlan(allTrades) {
    // Select non-overlapping trades for each asset independently
    const btcSelected = selectNonOverlappingTrades(allTrades.BTCUSDT);
    const ethSelected = selectNonOverlappingTrades(allTrades.ETHUSDT);
    const bnbSelected = selectNonOverlappingTrades(allTrades.BNBUSDT);
    console.log(`    Selected trades: BTC=${btcSelected.length}, ETH=${ethSelected.length}, BNB=${bnbSelected.length}`);
    // Merge all selected trades
    const allSelected = [...btcSelected, ...ethSelected, ...bnbSelected];
    // Sort by entry time (chronological order)
    allSelected.sort((a, b) => a.entryMinuteIndex - b.entryMinuteIndex);
    // Calculate max concurrent trades
    const maxConcurrent = calculateMaxConcurrency(allSelected);
    return {
        trades: allSelected,
        maxConcurrentTrades: maxConcurrent,
        totalTrades: allSelected.length,
    };
}
/**
 * Calculate the maximum number of trades that will be open simultaneously.
 *
 * Uses a "sweep line" algorithm:
 * 1. Create events for each trade start (+1) and end (-1)
 * 2. Sort events by time
 * 3. Sweep through, tracking current count
 * 4. Record the maximum
 */
function calculateMaxConcurrency(trades) {
    if (trades.length === 0)
        return 0;
    const events = [];
    for (const trade of trades) {
        events.push({ time: trade.entryMinuteIndex, delta: +1 });
        events.push({ time: trade.exitMinuteIndex, delta: -1 });
    }
    // Sort by time (if same time, process exits before entries to avoid over-counting)
    events.sort((a, b) => {
        if (a.time !== b.time)
            return a.time - b.time;
        return a.delta - b.delta; // -1 (exit) before +1 (entry)
    });
    // Sweep through
    let current = 0;
    let max = 0;
    for (const event of events) {
        current += event.delta;
        max = Math.max(max, current);
    }
    return max;
}
// =============================================================================
// PROFIT CALCULATION HELPERS
// =============================================================================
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
function calculateWinMultiplier(leverage, tpSlPercent) {
    return 1 + (leverage * tpSlPercent) / 100;
}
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
function estimateMaxBalance(plan, initialBalance, leverage, tpSlPercent) {
    const multiplier = calculateWinMultiplier(leverage, tpSlPercent);
    // If all trades are sequential: balance = initial * multiplier^numTrades
    return initialBalance * Math.pow(multiplier, plan.totalTrades);
}
/**
 * Check how many sequential trades are needed to reach $1M from $10k.
 *
 * Solves: 10000 * multiplier^n >= 1000000
 *         multiplier^n >= 100
 *         n >= log(100) / log(multiplier)
 */
function tradesNeededForMillion(leverage, tpSlPercent) {
    const multiplier = calculateWinMultiplier(leverage, tpSlPercent);
    const target = 100; // 100x growth needed (10k -> 1M)
    return Math.ceil(Math.log(target) / Math.log(multiplier));
}
// =============================================================================
// CONFIGURATION OPTIMIZATION
// =============================================================================
/**
 * All leverage options to try.
 */
exports.LEVERAGE_OPTIONS = [2, 5, 10, 20];
/**
 * TP/SL percentages to try (positive integers as required by problem).
 *
 * Lower percentages = more frequent trades but smaller profit per trade
 * Higher percentages = fewer trades but larger profit per trade
 *
 * We'll try a range and see what works best.
 */
exports.TP_SL_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
/**
 * Find the best configuration for a given day's data.
 *
 * Tries all combinations of leverage and TP/SL percentage,
 * returns the one that yields the highest estimated profit.
 */
function findBestConfig(allTrades, findWinningTradesFn, dayCandles) {
    let best = null;
    for (const tpSlPercent of exports.TP_SL_OPTIONS) {
        // Find winning trades for this TP/SL percentage
        const trades = findWinningTradesFn(dayCandles, tpSlPercent);
        const plan = createTradePlan(trades);
        for (const leverage of exports.LEVERAGE_OPTIONS) {
            const estimated = estimateMaxBalance(plan, 10000, leverage, tpSlPercent);
            if (!best || estimated > best.estimatedBalance) {
                best = { leverage, tpSlPercent, estimatedBalance: estimated, plan };
            }
        }
    }
    return best;
}
