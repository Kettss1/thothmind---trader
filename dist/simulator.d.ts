/**
 * SIMULATOR - Executes a trade plan and tracks balance
 *
 * This module simulates the actual execution of trades:
 * - Tracks available and allocated capital
 * - Handles parallel trades (splits capital between concurrent trades)
 * - Records detailed trade execution history
 * - Calculates final balance and statistics
 */
import { SimulationConfig, SimulationResult } from './types';
import { TradePlan } from './optimizer';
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
export declare function runSimulation(plan: TradePlan, config: SimulationConfig, date: string): SimulationResult;
/**
 * Run simulation with "sequential only" strategy.
 *
 * This version waits for all active trades to close before opening new ones.
 * This maximizes compounding but may result in fewer total trades.
 */
export declare function runSimulationSequential(plan: TradePlan, config: SimulationConfig, date: string): SimulationResult;
/**
 * Format a simulation result as a readable string.
 */
export declare function formatResult(result: SimulationResult): string;
/**
 * Format trade sequence for the required output format.
 */
export declare function formatTradeSequence(result: SimulationResult): string;
