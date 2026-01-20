"use strict";
/**
 * DATA LOADER - Downloads and parses Binance futures data
 *
 * Binance provides free historical data in ZIP files containing CSVs.
 * This module handles downloading, extracting, and parsing that data.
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.downloadAssetData = downloadAssetData;
exports.downloadDayData = downloadDayData;
exports.getDecember2025Dates = getDecember2025Dates;
exports.downloadAllDecemberData = downloadAllDecemberData;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const https = __importStar(require("https"));
const adm_zip_1 = __importDefault(require("adm-zip"));
// =============================================================================
// CONSTANTS
// =============================================================================
/**
 * Base URL for Binance futures kline (candlestick) data.
 *
 * "Kline" is just another word for candlestick data.
 * "um" stands for USDT-Margined futures (as opposed to coin-margined).
 */
const BINANCE_BASE_URL = 'https://data.binance.vision/data/futures/um/daily/klines';
/** Directory where we store downloaded data */
const DATA_DIR = path.join(__dirname, '..', 'data');
/** All assets we need to download */
const ASSETS = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT'];
// =============================================================================
// HELPER FUNCTIONS
// =============================================================================
/**
 * Ensure the data directory exists.
 */
function ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
}
/**
 * Build the download URL for a specific asset and date.
 *
 * Example URL:
 * https://data.binance.vision/data/futures/um/daily/klines/BTCUSDT/1m/BTCUSDT-1m-2025-12-01.zip
 */
function buildDownloadUrl(asset, date) {
    const filename = `${asset}-1m-${date}.zip`;
    return `${BINANCE_BASE_URL}/${asset}/1m/${filename}`;
}
/**
 * Get the local file path for a downloaded ZIP.
 */
function getLocalZipPath(asset, date) {
    return path.join(DATA_DIR, `${asset}-1m-${date}.zip`);
}
/**
 * Get the local file path for an extracted CSV.
 */
function getLocalCsvPath(asset, date) {
    return path.join(DATA_DIR, `${asset}-1m-${date}.csv`);
}
/**
 * Download a file from a URL to a local path.
 *
 * Returns a Promise that resolves when download is complete.
 */
function downloadFile(url, destPath) {
    return new Promise((resolve, reject) => {
        console.log(`  Downloading: ${url}`);
        const file = fs.createWriteStream(destPath);
        https.get(url, (response) => {
            // Handle redirects (3xx status codes)
            if (response.statusCode === 301 || response.statusCode === 302) {
                const redirectUrl = response.headers.location;
                if (redirectUrl) {
                    file.close();
                    fs.unlinkSync(destPath); // Remove empty file
                    downloadFile(redirectUrl, destPath).then(resolve).catch(reject);
                    return;
                }
            }
            // Check for errors (4xx, 5xx status codes)
            if (response.statusCode !== 200) {
                file.close();
                fs.unlinkSync(destPath); // Remove empty file
                reject(new Error(`HTTP ${response.statusCode} for ${url}`));
                return;
            }
            // Pipe the response to the file
            response.pipe(file);
            file.on('finish', () => {
                file.close();
                console.log(`  Downloaded: ${path.basename(destPath)}`);
                resolve();
            });
            file.on('error', (err) => {
                file.close();
                fs.unlinkSync(destPath);
                reject(err);
            });
        }).on('error', (err) => {
            file.close();
            if (fs.existsSync(destPath)) {
                fs.unlinkSync(destPath);
            }
            reject(err);
        });
    });
}
/**
 * Extract a ZIP file and return the CSV content as a string.
 */
function extractZip(zipPath) {
    const zip = new adm_zip_1.default(zipPath);
    const entries = zip.getEntries();
    // Find the CSV file in the ZIP
    const csvEntry = entries.find((entry) => entry.entryName.endsWith('.csv'));
    if (!csvEntry) {
        throw new Error(`No CSV file found in ${zipPath}`);
    }
    // Read the CSV content as a string
    return csvEntry.getData().toString('utf8');
}
/**
 * Parse a CSV string into an array of Candle objects.
 *
 * Binance CSV format (no header row):
 * Column 0:  open_time (Unix timestamp in milliseconds)
 * Column 1:  open price
 * Column 2:  high price
 * Column 3:  low price
 * Column 4:  close price
 * Column 5:  volume
 * Column 6:  close_time
 * Column 7:  quote_volume
 * Column 8:  count (number of trades)
 * Column 9:  taker_buy_volume
 * Column 10: taker_buy_quote_volume
 * Column 11: ignore
 */
function parseCsv(csvContent) {
    const lines = csvContent.trim().split('\n');
    const candles = [];
    for (const line of lines) {
        // Skip empty lines
        if (!line.trim())
            continue;
        const columns = line.split(',');
        // We need at least 6 columns (timestamp, OHLC, volume)
        if (columns.length < 6) {
            console.warn(`Skipping malformed line: ${line}`);
            continue;
        }
        const candle = {
            timestamp: parseInt(columns[0], 10),
            open: parseFloat(columns[1]),
            high: parseFloat(columns[2]),
            low: parseFloat(columns[3]),
            close: parseFloat(columns[4]),
            volume: parseFloat(columns[5]),
        };
        // Validate the candle data
        if (isNaN(candle.timestamp) || isNaN(candle.open) || isNaN(candle.high) ||
            isNaN(candle.low) || isNaN(candle.close)) {
            console.warn(`Skipping invalid candle: ${line}`);
            continue;
        }
        candles.push(candle);
    }
    return candles;
}
// =============================================================================
// MAIN EXPORT FUNCTIONS
// =============================================================================
/**
 * Download data for a single asset and date.
 *
 * Returns the parsed candles array.
 */
async function downloadAssetData(asset, date) {
    ensureDataDir();
    const csvPath = getLocalCsvPath(asset, date);
    // Check if we already have the CSV (cached)
    if (fs.existsSync(csvPath)) {
        console.log(`  Using cached: ${path.basename(csvPath)}`);
        const csvContent = fs.readFileSync(csvPath, 'utf8');
        return parseCsv(csvContent);
    }
    const zipPath = getLocalZipPath(asset, date);
    // Download the ZIP if we don't have it
    if (!fs.existsSync(zipPath)) {
        const url = buildDownloadUrl(asset, date);
        await downloadFile(url, zipPath);
    }
    // Extract and parse
    const csvContent = extractZip(zipPath);
    // Cache the CSV for future runs
    fs.writeFileSync(csvPath, csvContent);
    return parseCsv(csvContent);
}
/**
 * Download data for all assets for a specific date.
 *
 * Returns a DayData object with candles for all three assets.
 */
async function downloadDayData(date) {
    console.log(`\nDownloading data for ${date}...`);
    const [btcCandles, ethCandles, bnbCandles] = await Promise.all([
        downloadAssetData('BTCUSDT', date),
        downloadAssetData('ETHUSDT', date),
        downloadAssetData('BNBUSDT', date),
    ]);
    console.log(`  BTC: ${btcCandles.length} candles`);
    console.log(`  ETH: ${ethCandles.length} candles`);
    console.log(`  BNB: ${bnbCandles.length} candles`);
    return {
        date,
        candles: {
            BTCUSDT: btcCandles,
            ETHUSDT: ethCandles,
            BNBUSDT: bnbCandles,
        },
    };
}
/**
 * Generate all dates in December 2025.
 *
 * Returns an array like: ["2025-12-01", "2025-12-02", ..., "2025-12-31"]
 */
function getDecember2025Dates() {
    const dates = [];
    for (let day = 1; day <= 31; day++) {
        // Pad day with leading zero if needed (1 -> "01", 15 -> "15")
        const dayStr = day.toString().padStart(2, '0');
        dates.push(`2025-12-${dayStr}`);
    }
    return dates;
}
/**
 * Download data for all days in December 2025.
 *
 * Returns an array of DayData objects.
 */
async function downloadAllDecemberData() {
    const dates = getDecember2025Dates();
    const allData = [];
    for (const date of dates) {
        try {
            const dayData = await downloadDayData(date);
            allData.push(dayData);
        }
        catch (error) {
            console.error(`Failed to download data for ${date}:`, error);
            // Continue with other days even if one fails
        }
    }
    return allData;
}
