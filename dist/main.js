"use strict";
/**
 * MAIN - Entry point for the trading simulator
 *
 * This orchestrates the entire simulation:
 * 1. Download data for all days in December 2025
 * 2. For each day, find the optimal configuration
 * 3. Run the simulation
 * 4. Output results
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const dataLoader_1 = require("./dataLoader");
const tradeAnalyzer_1 = require("./tradeAnalyzer");
const optimizer_1 = require("./optimizer");
const simulator_1 = require("./simulator");
// =============================================================================
// CONFIGURATION
// =============================================================================
const INITIAL_BALANCE = 10000; // $10,000 starting capital
const TARGET_BALANCE = 1000000; // $1,000,000 goal
const OUTPUT_DIR = path.join(__dirname, '..', 'output');
// =============================================================================
// HELPER FUNCTIONS
// =============================================================================
/**
 * Ensure output directory exists.
 */
function ensureOutputDir() {
    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }
}
/**
 * Save simulation result to a file.
 */
function saveResult(result) {
    ensureOutputDir();
    const filename = `${result.date}.txt`;
    const filepath = path.join(OUTPUT_DIR, filename);
    const content = (0, simulator_1.formatTradeSequence)(result);
    fs.writeFileSync(filepath, content);
    console.log(`  Saved: ${filename}`);
}
/**
 * Print a summary table of all configurations for a given TP/SL%.
 */
function printConfigSummary() {
    console.log('\n========================================');
    console.log('Configuration Reference');
    console.log('========================================');
    console.log('\nProfit multiplier per winning trade (capital × multiplier):');
    console.log('');
    console.log('TP/SL%  |  2x Lev  |  5x Lev  |  10x Lev  |  20x Lev');
    console.log('--------|----------|----------|-----------|----------');
    for (const tpSl of [1, 2, 3, 5, 10]) {
        const row = [tpSl.toString().padStart(5) + '%'];
        for (const lev of optimizer_1.LEVERAGE_OPTIONS) {
            const mult = (0, optimizer_1.calculateWinMultiplier)(lev, tpSl);
            row.push(mult.toFixed(2).padStart(8));
        }
        console.log(row.join('  |  '));
    }
    console.log('\nTrades needed to reach $1M from $10k (100x growth):');
    console.log('');
    console.log('TP/SL%  |  2x Lev  |  5x Lev  |  10x Lev  |  20x Lev');
    console.log('--------|----------|----------|-----------|----------');
    for (const tpSl of [1, 2, 3, 5, 10]) {
        const row = [tpSl.toString().padStart(5) + '%'];
        for (const lev of optimizer_1.LEVERAGE_OPTIONS) {
            const trades = (0, optimizer_1.tradesNeededForMillion)(lev, tpSl);
            row.push(trades.toString().padStart(8));
        }
        console.log(row.join('  |  '));
    }
}
// =============================================================================
// MAIN SIMULATION LOGIC
// =============================================================================
/**
 * Find the best configuration for a single day.
 *
 * Tries all combinations of leverage and TP/SL percentage,
 * runs simulation for each, and returns the best result.
 */
async function findBestConfigForDay(dayData) {
    let bestResult = null;
    console.log(`\nFinding best configuration for ${dayData.date}...`);
    for (const tpSlPercent of optimizer_1.TP_SL_OPTIONS) {
        // Find winning trades for this TP/SL percentage
        const winningTrades = (0, tradeAnalyzer_1.findAllWinningTrades)(dayData.candles, tpSlPercent);
        const plan = (0, optimizer_1.createTradePlan)(winningTrades);
        if (plan.totalTrades === 0) {
            console.log(`    No winning trades found for ${tpSlPercent}% TP/SL`);
            continue;
        }
        for (const leverage of optimizer_1.LEVERAGE_OPTIONS) {
            const config = {
                tpSlPercent,
                leverage,
                initialBalance: INITIAL_BALANCE,
            };
            // Run simulation (using sequential strategy for maximum compounding)
            const result = (0, simulator_1.runSimulationSequential)(plan, config, dayData.date);
            // Track best result
            if (!bestResult || result.finalBalance > bestResult.finalBalance) {
                bestResult = result;
            }
            // Early exit if we've reached the goal
            if (result.reachedMillion) {
                console.log(`    Found $1M config: ${leverage}x leverage, ${tpSlPercent}% TP/SL, ${result.totalTrades} trades`);
            }
        }
    }
    if (!bestResult) {
        // Create a "no trades" result
        bestResult = {
            date: dayData.date,
            config: { tpSlPercent: 5, leverage: 20, initialBalance: INITIAL_BALANCE },
            finalBalance: INITIAL_BALANCE,
            reachedMillion: false,
            trades: [],
            totalTrades: 0,
            returnPercent: 0,
        };
    }
    return bestResult;
}
/**
 * Run simulation for all days in December 2025.
 */
async function runAllSimulations() {
    console.log('========================================');
    console.log('Crypto Trading Simulator');
    console.log('========================================');
    console.log(`Initial Balance: $${INITIAL_BALANCE.toLocaleString()}`);
    console.log(`Target: $${TARGET_BALANCE.toLocaleString()}`);
    console.log('');
    printConfigSummary();
    const dates = (0, dataLoader_1.getDecember2025Dates)();
    const results = [];
    let daysReachedMillion = 0;
    for (const date of dates) {
        try {
            // Download data for this day
            const dayData = await (0, dataLoader_1.downloadDayData)(date);
            // Find best configuration and run simulation
            const result = await findBestConfigForDay(dayData);
            results.push(result);
            // Print summary
            console.log((0, simulator_1.formatResult)(result));
            // Save detailed result to file
            saveResult(result);
            if (result.reachedMillion) {
                daysReachedMillion++;
            }
        }
        catch (error) {
            console.error(`Error processing ${date}:`, error);
        }
    }
    // Print final summary
    console.log('\n========================================');
    console.log('FINAL SUMMARY');
    console.log('========================================');
    console.log(`Total days processed: ${results.length}`);
    console.log(`Days that reached $1M: ${daysReachedMillion}`);
    if (results.length > 0) {
        const bestDay = results.reduce((a, b) => a.finalBalance > b.finalBalance ? a : b);
        console.log(`Best day: ${bestDay.date} with $${bestDay.finalBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}`);
        const avgFinalBalance = results.reduce((sum, r) => sum + r.finalBalance, 0) / results.length;
        console.log(`Average final balance: $${avgFinalBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}`);
    }
    // Save summary
    ensureOutputDir();
    const summaryPath = path.join(OUTPUT_DIR, 'summary.txt');
    const summaryContent = results
        .map((r) => `${r.date}: $${r.finalBalance.toFixed(2)} (${r.reachedMillion ? 'REACHED $1M' : 'did not reach $1M'}) - ${r.config.leverage}x, ${r.config.tpSlPercent}% TP/SL, ${r.totalTrades} trades`)
        .join('\n');
    fs.writeFileSync(summaryPath, summaryContent);
    console.log(`\nSummary saved to: ${summaryPath}`);
}
/**
 * Run simulation for a single day (for testing).
 */
async function runSingleDay(date) {
    console.log('========================================');
    console.log(`Single Day Simulation: ${date}`);
    console.log('========================================');
    printConfigSummary();
    try {
        const dayData = await (0, dataLoader_1.downloadDayData)(date);
        const result = await findBestConfigForDay(dayData);
        console.log((0, simulator_1.formatResult)(result));
        saveResult(result);
    }
    catch (error) {
        console.error(`Error:`, error);
    }
}
// =============================================================================
// ENTRY POINT
// =============================================================================
async function main() {
    const args = process.argv.slice(2);
    if (args.length > 0 && args[0].match(/^\d{4}-\d{2}-\d{2}$/)) {
        // Run for a specific date
        await runSingleDay(args[0]);
    }
    else {
        // Run for all of December 2025
        await runAllSimulations();
    }
}
main().catch(console.error);
