/**
 * TYPES.TS - All type definitions for the trading simulator
 *
 * This file contains all the TypeScript interfaces (blueprints) that define
 * the shape of our data throughout the application.
 */

// =============================================================================
// BASIC DATA TYPES
// =============================================================================

/**
 * The three cryptocurrency pairs we're trading.
 *
 * What does "BTCUSDT" mean?
 * - BTC = Bitcoin (the cryptocurrency)
 * - USDT = Tether (a "stablecoin" pegged to US Dollar, so 1 USDT ≈ $1)
 * - Together: "Bitcoin priced in USDT" (essentially Bitcoin's dollar price)
 *
 * Same logic for ETH (Ethereum) and BNB (Binance Coin).
 */
export type Asset = 'BTCUSDT' | 'ETHUSDT' | 'BNBUSDT';

/**
 * Trade direction - are we betting price goes UP or DOWN?
 *
 * LONG: We profit if price INCREASES
 *   - "I think Bitcoin will go UP, so I'm going LONG"
 *   - Buy low, sell high (the intuitive way)
 *
 * SHORT: We profit if price DECREASES
 *   - "I think Bitcoin will go DOWN, so I'm going SHORT"
 *   - This is possible in futures trading (you're essentially borrowing
 *     the asset, selling it, then buying it back cheaper later)
 */
export type Direction = 'LONG' | 'SHORT';

/**
 * Available leverage options.
 *
 * Leverage = multiplier for your gains AND losses
 *
 * Example with $100 and 10% price move:
 *   - 2x leverage:  $100 × 10% × 2 = $20 profit (20% return)
 *   - 5x leverage:  $100 × 10% × 5 = $50 profit (50% return)
 *   - 10x leverage: $100 × 10% × 10 = $100 profit (100% return, doubled!)
 *   - 20x leverage: $100 × 10% × 20 = $200 profit (200% return, tripled!)
 *
 * Higher leverage = higher risk/reward. In this simulation, since we
 * know the future, we'll always win, so higher leverage = more profit!
 */
export type Leverage = 2 | 5 | 10 | 20;

// =============================================================================
// PRICE DATA TYPES
// =============================================================================

/**
 * A "candle" represents price movement over a time period (1 minute in our case).
 *
 * Why "candle"? In trading charts, these are drawn as candle-shaped figures:
 *
 *     │       ← High (the "wick" extends to highest price)
 *    ┌┴┐
 *    │ │      ← Body (Open to Close)
 *    └┬┘
 *     │       ← Low (the "wick" extends to lowest price)
 *
 * With 1-minute candles over 24 hours, we have 1440 candles per day (60 × 24).
 */
export interface Candle {
  /** Unix timestamp in milliseconds (when this minute started) */
  timestamp: number;

  /** Opening price - the price at the START of this minute */
  open: number;

  /** High price - the HIGHEST price reached during this minute */
  high: number;

  /** Low price - the LOWEST price reached during this minute */
  low: number;

  /** Closing price - the price at the END of this minute */
  close: number;

  /** Trading volume - how much was traded (not used in our simulation) */
  volume: number;
}

/**
 * Price data for all three assets for a single day.
 *
 * Each asset has an array of 1440 candles (one per minute).
 */
export interface DayData {
  /** The date string, e.g., "2025-12-01" */
  date: string;

  /** Candle arrays for each asset */
  candles: {
    BTCUSDT: Candle[];
    ETHUSDT: Candle[];
    BNBUSDT: Candle[];
  };
}

// =============================================================================
// TRADE ANALYSIS TYPES
// =============================================================================

/**
 * What happened when we checked if TP or SL was hit?
 *
 * TP_HIT: Take Profit was hit first - we WIN!
 * SL_HIT: Stop Loss was hit first - we LOSE
 * NONE: Neither was hit yet (price is still between TP and SL)
 * AMBIGUOUS: Both TP and SL prices are within the candle's range,
 *            so we can't tell which was hit first. We'll SKIP these.
 */
export type TradeOutcome = 'TP_HIT' | 'SL_HIT' | 'NONE' | 'AMBIGUOUS';

/**
 * A potential trade opportunity we've identified.
 *
 * This represents: "If we enter a trade at this minute, here's what happens."
 * We pre-compute these for ALL possible entry points, then pick the best ones.
 */
export interface TradeOpportunity {
  /** Which asset (BTC, ETH, or BNB) */
  asset: Asset;

  /** LONG (betting price goes up) or SHORT (betting price goes down) */
  direction: Direction;

  /**
   * Entry minute index (0-1439)
   * Index 0 = first minute of the day, index 1439 = last minute
   */
  entryMinuteIndex: number;

  /** The price when we enter the trade */
  entryPrice: number;

  /**
   * Exit minute index - when does this trade close?
   * Will be > entryMinuteIndex (trades close in the future)
   */
  exitMinuteIndex: number;

  /** The price when we exit (either TP or SL price) */
  exitPrice: number;

  /** Did we hit TP (win) or SL (lose)? */
  outcome: 'WIN' | 'LOSE';
}

// =============================================================================
// SIMULATION TYPES
// =============================================================================

/**
 * Configuration for a simulation run.
 *
 * Each simulation uses ONE fixed TP/SL percentage and ONE fixed leverage.
 * We'll run multiple simulations with different configs to find the best one.
 */
export interface SimulationConfig {
  /**
   * The TP/SL percentage (the "x" value).
   * Example: 5 means +5% take profit, -5% stop loss
   */
  tpSlPercent: number;

  /** Leverage multiplier (2, 5, 10, or 20) */
  leverage: Leverage;

  /** Starting money (always $10,000) */
  initialBalance: number;
}

/**
 * A trade that we actually execute in our simulation.
 */
export interface ExecutedTrade {
  /** Which asset we traded */
  asset: Asset;

  /** Trade direction */
  direction: Direction;

  /** When we entered (minute index) */
  entryMinuteIndex: number;

  /** When we exited (minute index) */
  exitMinuteIndex: number;

  /** Entry price */
  entryPrice: number;

  /** Exit price */
  exitPrice: number;

  /** How much capital we allocated to this trade */
  capitalAllocated: number;

  /** Our balance BEFORE this trade */
  balanceBefore: number;

  /** Our balance AFTER this trade */
  balanceAfter: number;

  /** Profit (positive) or loss (negative) from this trade */
  profit: number;
}

/**
 * The result of running a simulation for one day.
 */
export interface SimulationResult {
  /** The date we simulated */
  date: string;

  /** The configuration used */
  config: SimulationConfig;

  /** Final balance at end of day */
  finalBalance: number;

  /** Did we reach $1,000,000? */
  reachedMillion: boolean;

  /** List of all trades we executed */
  trades: ExecutedTrade[];

  /** Total number of trades */
  totalTrades: number;

  /** Percentage return (e.g., 9900 means 9900% = 100x) */
  returnPercent: number;
}

/**
 * Summary of results across all days in December 2025.
 */
export interface MonthSummary {
  /** Results for each day */
  dailyResults: SimulationResult[];

  /** How many days reached $1M? */
  daysReachedMillion: number;

  /** Best single day result */
  bestDay: SimulationResult | null;

  /** Best config overall (most consistent) */
  bestConfig: SimulationConfig | null;
}
