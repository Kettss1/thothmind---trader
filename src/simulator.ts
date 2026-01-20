/**
 * SIMULATOR - Executes a trade plan and tracks balance
 *
 * This module simulates the actual execution of trades:
 * - Tracks available and allocated capital
 * - Handles parallel trades (splits capital between concurrent trades)
 * - Records detailed trade execution history
 * - Calculates final balance and statistics
 */

import {
  Asset,
  Leverage,
  TradeOpportunity,
  ExecutedTrade,
  SimulationConfig,
  SimulationResult,
} from './types';
import { TradePlan, calculateWinMultiplier } from './optimizer';

// =============================================================================
// SIMULATION STATE
// =============================================================================

/**
 * An active trade that's currently open.
 */
interface ActiveTrade {
  /** The original trade opportunity */
  trade: TradeOpportunity;
  /** How much capital we allocated to this trade */
  capitalAllocated: number;
  /** Our balance when we entered */
  balanceAtEntry: number;
}

/**
 * State of the simulation at any point in time.
 */
interface SimulationState {
  /** Current minute index (0-1439) */
  currentMinute: number;
  /** Available cash (not allocated to any trade) */
  availableBalance: number;
  /** Currently active trades */
  activeTrades: ActiveTrade[];
  /** Completed trades */
  completedTrades: ExecutedTrade[];
}

// =============================================================================
// SIMULATION LOGIC
// =============================================================================

/**
 * Run a simulation for a single day.
 *
 * The simulation proceeds minute by minute:
 * 1. Check if any active trades should close (exit minute reached)
 * 2. Collect profits from closed trades
 * 3. Check if any new trades should open
 * 4. Allocate capital to new trades
 *
 * Capital Allocation Strategy for Parallel Trades:
 * When multiple trades overlap, we split available capital equally among
 * all trades that will be active. This is a simple strategy - more complex
 * strategies could potentially yield better results.
 *
 * @param plan - The trade plan to execute
 * @param config - Simulation configuration (leverage, TP/SL, initial balance)
 * @param date - The date string for this simulation
 * @returns Detailed simulation results
 */
export function runSimulation(
  plan: TradePlan,
  config: SimulationConfig,
  date: string
): SimulationResult {
  const { leverage, tpSlPercent, initialBalance } = config;
  const winMultiplier = calculateWinMultiplier(leverage, tpSlPercent);

  // Initialize state
  const state: SimulationState = {
    currentMinute: 0,
    availableBalance: initialBalance,
    activeTrades: [],
    completedTrades: [],
  };

  // Group trades by entry minute for efficient lookup
  const tradesByEntryMinute = new Map<number, TradeOpportunity[]>();
  for (const trade of plan.trades) {
    const existing = tradesByEntryMinute.get(trade.entryMinuteIndex) || [];
    existing.push(trade);
    tradesByEntryMinute.set(trade.entryMinuteIndex, existing);
  }

  // Simulate minute by minute (1440 minutes in a day)
  for (let minute = 0; minute < 1440; minute++) {
    state.currentMinute = minute;

    // Step 1: Close trades that have reached their exit minute
    const tradesToClose = state.activeTrades.filter(
      (at) => at.trade.exitMinuteIndex === minute
    );

    for (const activeTrade of tradesToClose) {
      // Calculate profit: capital * winMultiplier
      const exitValue = activeTrade.capitalAllocated * winMultiplier;
      const profit = exitValue - activeTrade.capitalAllocated;

      // Add profit back to available balance
      state.availableBalance += exitValue;

      // Record the completed trade
      const executed: ExecutedTrade = {
        asset: activeTrade.trade.asset,
        direction: activeTrade.trade.direction,
        entryMinuteIndex: activeTrade.trade.entryMinuteIndex,
        exitMinuteIndex: activeTrade.trade.exitMinuteIndex,
        entryPrice: activeTrade.trade.entryPrice,
        exitPrice: activeTrade.trade.exitPrice,
        capitalAllocated: activeTrade.capitalAllocated,
        balanceBefore: activeTrade.balanceAtEntry,
        balanceAfter: state.availableBalance,
        profit,
      };
      state.completedTrades.push(executed);

      // Remove from active trades
      const index = state.activeTrades.indexOf(activeTrade);
      state.activeTrades.splice(index, 1);
    }

    // Step 2: Open new trades that start at this minute
    const newTrades = tradesByEntryMinute.get(minute) || [];

    if (newTrades.length > 0 && state.availableBalance > 0) {
      // Calculate how many trades will be active after opening these
      // We need to consider current active trades + new trades
      const totalActiveAfterOpen = state.activeTrades.length + newTrades.length;

      // For simplicity, allocate all available capital equally among new trades
      // (More sophisticated strategies could consider trade duration, etc.)
      const capitalPerNewTrade = state.availableBalance / newTrades.length;

      for (const trade of newTrades) {
        // Check if we already have an active trade on this asset
        // (shouldn't happen with our optimizer, but let's be safe)
        const existingOnAsset = state.activeTrades.find(
          (at) => at.trade.asset === trade.asset
        );
        if (existingOnAsset) {
          console.warn(
            `Warning: Skipping trade on ${trade.asset} at minute ${minute} - already have active trade`
          );
          continue;
        }

        const activeTrade: ActiveTrade = {
          trade,
          capitalAllocated: capitalPerNewTrade,
          balanceAtEntry: state.availableBalance,
        };

        state.activeTrades.push(activeTrade);
        state.availableBalance -= capitalPerNewTrade;
      }
    }
  }

  // Handle any trades still active at end of day (shouldn't happen with our optimizer)
  if (state.activeTrades.length > 0) {
    console.warn(
      `Warning: ${state.activeTrades.length} trades still active at end of day`
    );
    // Return their capital (no profit/loss since trade didn't complete)
    for (const activeTrade of state.activeTrades) {
      state.availableBalance += activeTrade.capitalAllocated;
    }
  }

  // Calculate final statistics
  const finalBalance = state.availableBalance;
  const returnPercent = ((finalBalance - initialBalance) / initialBalance) * 100;

  return {
    date,
    config,
    finalBalance,
    reachedMillion: finalBalance >= 1000000,
    trades: state.completedTrades,
    totalTrades: state.completedTrades.length,
    returnPercent,
  };
}

// =============================================================================
// ALTERNATIVE SIMULATION STRATEGIES
// =============================================================================

/**
 * Run simulation with "sequential only" strategy.
 *
 * This version waits for all active trades to close before opening new ones.
 * This maximizes compounding but may result in fewer total trades.
 */
export function runSimulationSequential(
  plan: TradePlan,
  config: SimulationConfig,
  date: string
): SimulationResult {
  const { leverage, tpSlPercent, initialBalance } = config;
  const winMultiplier = calculateWinMultiplier(leverage, tpSlPercent);

  let balance = initialBalance;
  const completedTrades: ExecutedTrade[] = [];

  // Sort trades by entry time
  const sortedTrades = [...plan.trades].sort(
    (a, b) => a.entryMinuteIndex - b.entryMinuteIndex
  );

  let lastExitMinute = -1;

  for (const trade of sortedTrades) {
    // Only take this trade if it doesn't overlap with previous
    if (trade.entryMinuteIndex >= lastExitMinute) {
      const capitalAllocated = balance; // Use full balance
      const balanceBefore = balance;

      // Execute trade: balance * winMultiplier
      balance = balance * winMultiplier;

      const executed: ExecutedTrade = {
        asset: trade.asset,
        direction: trade.direction,
        entryMinuteIndex: trade.entryMinuteIndex,
        exitMinuteIndex: trade.exitMinuteIndex,
        entryPrice: trade.entryPrice,
        exitPrice: trade.exitPrice,
        capitalAllocated,
        balanceBefore,
        balanceAfter: balance,
        profit: balance - balanceBefore,
      };
      completedTrades.push(executed);

      lastExitMinute = trade.exitMinuteIndex;
    }
  }

  const returnPercent = ((balance - initialBalance) / initialBalance) * 100;

  return {
    date,
    config,
    finalBalance: balance,
    reachedMillion: balance >= 1000000,
    trades: completedTrades,
    totalTrades: completedTrades.length,
    returnPercent,
  };
}

// =============================================================================
// OUTPUT FORMATTING
// =============================================================================

/**
 * Format a simulation result as a readable string.
 */
export function formatResult(result: SimulationResult): string {
  const lines: string[] = [
    `\n========================================`,
    `Date: ${result.date}`,
    `========================================`,
    `Configuration:`,
    `  - Leverage: ${result.config.leverage}x`,
    `  - TP/SL: ±${result.config.tpSlPercent}%`,
    `  - Initial Balance: $${result.config.initialBalance.toLocaleString()}`,
    ``,
    `Results:`,
    `  - Final Balance: $${result.finalBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    `  - Return: ${result.returnPercent.toFixed(2)}%`,
    `  - Total Trades: ${result.totalTrades}`,
    `  - Reached $1M: ${result.reachedMillion ? 'YES!' : 'No'}`,
    ``,
    `Trade Sequence:`,
  ];

  for (let i = 0; i < result.trades.length; i++) {
    const trade = result.trades[i];
    const durationMins = trade.exitMinuteIndex - trade.entryMinuteIndex;
    lines.push(
      `  ${i + 1}. [${trade.asset}] ${trade.direction} @ minute ${trade.entryMinuteIndex}` +
      ` -> exit @ minute ${trade.exitMinuteIndex} (${durationMins} min)` +
      ` | Entry: $${trade.entryPrice.toFixed(2)} | Exit: $${trade.exitPrice.toFixed(2)}` +
      ` | Capital: $${trade.capitalAllocated.toFixed(2)} -> $${trade.balanceAfter.toFixed(2)}`
    );
  }

  return lines.join('\n');
}

/**
 * Format trade sequence for the required output format.
 */
export function formatTradeSequence(result: SimulationResult): string {
  const lines: string[] = [
    `Date: ${result.date}`,
    `Can reach $1M: ${result.reachedMillion ? 'YES' : 'NO'}`,
    `Maximum balance: $${result.finalBalance.toFixed(2)}`,
    `Configuration: ${result.config.leverage}x leverage, ±${result.config.tpSlPercent}% TP/SL`,
    ``,
    `Trade sequence (${result.totalTrades} trades):`,
  ];

  for (const trade of result.trades) {
    const entryTime = minuteToTime(trade.entryMinuteIndex);
    const exitTime = minuteToTime(trade.exitMinuteIndex);
    lines.push(
      `  ${entryTime} - ${exitTime} | ${trade.asset} ${trade.direction} | ` +
      `Entry: $${trade.entryPrice.toFixed(2)} | TP: $${trade.exitPrice.toFixed(2)} | ` +
      `Balance: $${trade.balanceBefore.toFixed(2)} -> $${trade.balanceAfter.toFixed(2)}`
    );
  }

  return lines.join('\n');
}

/**
 * Convert minute index (0-1439) to time string (HH:MM).
 */
function minuteToTime(minuteIndex: number): string {
  const hours = Math.floor(minuteIndex / 60);
  const minutes = minuteIndex % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}
