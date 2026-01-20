/**
 * DATA LOADER - Downloads and parses Binance futures data
 *
 * Binance provides free historical data in ZIP files containing CSVs.
 * This module handles downloading, extracting, and parsing that data.
 */
import { Asset, Candle, DayData } from './types';
/**
 * Download data for a single asset and date.
 *
 * Returns the parsed candles array.
 */
export declare function downloadAssetData(asset: Asset, date: string): Promise<Candle[]>;
/**
 * Download data for all assets for a specific date.
 *
 * Returns a DayData object with candles for all three assets.
 */
export declare function downloadDayData(date: string): Promise<DayData>;
/**
 * Generate all dates in December 2025.
 *
 * Returns an array like: ["2025-12-01", "2025-12-02", ..., "2025-12-31"]
 */
export declare function getDecember2025Dates(): string[];
/**
 * Download data for all days in December 2025.
 *
 * Returns an array of DayData objects.
 */
export declare function downloadAllDecemberData(): Promise<DayData[]>;
