# Crypto Trading Simulator: Perfect Foresight Challenge

A solution to the "Can You Make $1M in 24 Hours?" trading challenge.

## Problem Summary

Given perfect knowledge of future cryptocurrency prices:
- **Start**: $10,000
- **Goal**: Determine if we can reach $1,000,000 within 24 hours
- **Data**: 1-minute candle data for BTC, ETH, BNB futures (December 2025)
- **Constraints**:
  - Symmetric TP/SL (Take Profit / Stop Loss) percentages
  - Same leverage (2x, 5x, 10x, or 20x) for all trades
  - Trades can only close when TP or SL is hit (no manual close)
  - Multiple trades allowed simultaneously across different assets

## Solution Approach

### Algorithm Design

1. **Trade Analysis Phase**
   - For each minute of the day, analyze potential LONG and SHORT trades
   - Determine if Take Profit (TP) or Stop Loss (SL) gets hit first
   - Skip ambiguous cases where both TP and SL could be hit in the same candle
   - Keep only guaranteed winning trades

2. **Optimization Phase**
   - Use the Activity Selection Algorithm (greedy) to find maximum non-overlapping trades per asset
   - Merge selected trades across all assets
   - Allow parallel trades on different assets

3. **Simulation Phase**
   - Execute trades sequentially to maximize compounding
   - Track capital allocation and balance changes
   - Record complete trade sequence for output

### Key Insight

With perfect foresight, we always know which direction (LONG/SHORT) will win. The challenge becomes a scheduling problem: **fit as many winning trades as possible into 24 hours while maximizing compound growth**.

The profit multiplier per winning trade is: `1 + (leverage × tpSlPercent / 100)`

| TP/SL % | 2x Leverage | 5x Leverage | 10x Leverage | 20x Leverage |
|---------|-------------|-------------|--------------|--------------|
| 1%      | 1.02        | 1.05        | 1.10         | **1.20**     |
| 2%      | 1.04        | 1.10        | 1.20         | **1.40**     |
| 5%      | 1.10        | 1.25        | 1.50         | **2.00**     |
| 10%     | 1.20        | 1.50        | 2.00         | **3.00**     |

To reach $1M from $10k (100x growth) with 20x leverage and 5% TP/SL:
- Each winning trade **doubles** your capital
- Only need **7 consecutive wins**: $10k → $20k → $40k → $80k → $160k → $320k → $640k → $1.28M

## Project Structure

```
├── src/
│   ├── types.ts           # TypeScript interfaces and type definitions
│   ├── dataLoader.ts      # Downloads and parses Binance CSV data
│   ├── tradeAnalyzer.ts   # Finds winning trade opportunities
│   ├── optimizer.ts       # Activity selection algorithm for trade scheduling
│   ├── simulator.ts       # Executes trades and tracks balance
│   └── main.ts            # Entry point
├── data/                  # Downloaded CSV files (auto-created)
├── output/                # Simulation results (auto-created)
├── package.json
├── tsconfig.json
└── README.md
```

## Installation & Usage

### Prerequisites
- Node.js 18+
- npm

### Setup
```bash
npm install
npm run build
```

### Run for All December 2025 Days
```bash
npm start
```

### Run for a Single Day
```bash
npm run dev -- 2025-12-01
```

## Output Format

For each day, the program outputs:
1. Whether $1M was achievable
2. The maximum balance reached
3. The optimal configuration (leverage, TP/SL percentage)
4. Complete trade sequence with timestamps and prices

Example output:
```
Date: 2025-12-01
Can reach $1M: YES
Maximum balance: $1648446.62
Configuration: 20x leverage, ±1% TP/SL

Trade sequence (28 trades):
  00:00 - 00:04 | BTCUSDT SHORT | Entry: $90376.80 | TP: $89473.03 | Balance: $10000.00 -> $12000.00
  00:04 - 00:10 | BTCUSDT SHORT | Entry: $89771.40 | TP: $88873.69 | Balance: $12000.00 -> $14400.00
  ...
```

## Technical Details

### Data Source
- Binance Futures 1-minute kline data
- Downloaded automatically from: `https://data.binance.vision/`
- Cached locally in `data/` directory for subsequent runs

### Ambiguous Case Handling
When a single candle's high-low range contains both TP and SL prices, we cannot determine which was hit first. These trades are **skipped** (conservative approach).

### Trade Selection Strategy
The optimizer uses the **Activity Selection Problem** algorithm:
1. Sort trades by exit time (ascending)
2. Greedily select trades that don't overlap
3. This maximizes the number of trades while allowing full capital compounding

### Parallel Trades
While parallel trades across different assets are supported, the sequential strategy typically yields better results due to compound growth.

## Results Summary

Sample results for December 2025:

| Date | Reached $1M | Final Balance | Config | Trades |
|------|-------------|---------------|--------|--------|
| 2025-12-01 | YES | $1,648,446.62 | 20x, ±1% | 28 |

(Full results generated after running the simulation for all days)

## Algorithm Complexity

- **Time Complexity**: O(n × m × log(m)) per day
  - n = number of configurations tested (leverage × TP/SL combinations)
  - m = number of candles (1440 per day)
- **Space Complexity**: O(m) for storing candles and trade opportunities

## Future Improvements

1. **Dynamic Programming**: Could potentially find better trade sequences than greedy selection
2. **Parallel Trade Optimization**: Smarter capital allocation when trades overlap
3. **Risk Analysis**: Add Monte Carlo simulation for robustness testing
4. **Backtesting Framework**: Support for different time periods and assets

## Author

Solution developed for the technical assessment.

---

*Note: This is a theoretical exercise. Real trading involves significant risks and past performance does not guarantee future results.*
