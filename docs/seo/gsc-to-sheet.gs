/**
 * Copies Google Search Console data into the "granadametro SEO" sheet,
 * one day at a time, so we keep history past the 16 months GSC retains.
 *
 * Setup (once): Extensions > Apps Script in the sheet, paste this file and appsscript.json,
 * check SITE_URL, run importAll, then run installDailyTrigger.
 *
 * Safe to re-run: the last imported day is stored in script properties and days are never
 * imported twice.
 */

const SITE_URL = 'sc-domain:granadametro.com'; // or 'https://granadametro.com/' for a URL-prefix property
const QUERIES_SHEET = 'GSC queries';
const PAGES_SHEET = 'GSC pages';
const LAG_DAYS = 3; // GSC data is final after ~2-3 days
const MAX_HISTORY_DAYS = 480; // a little under GSC's 16-month window
const ROW_LIMIT = 25000; // API maximum per request
const TIME_BUDGET_MS = 5 * 60 * 1000; // Apps Script stops runs at 6 minutes
const LAST_DAY_KEY = 'LAST_IMPORTED_DAY';
const API_BASE = 'https://searchconsole.googleapis.com/webmasters/v3/sites/';

/** Imports every day from the last imported one (or the start of GSC history) up to today - LAG_DAYS. */
function importAll() {
  const started = Date.now();
  const days = pendingDays_();
  for (const day of days) {
    if (Date.now() - started > TIME_BUDGET_MS) {
      console.log(`Time budget reached; run importAll again to continue from ${day}.`);
      return;
    }
    importDay_(day);
  }
  console.log(days.length ? `Imported ${days.length} day(s), up to ${days[days.length - 1]}.` : 'Nothing new to import.');
}

/** Called by the daily trigger. */
function dailyImport() {
  importAll();
}

/** Replaces any existing trigger for dailyImport with one that runs every morning. */
function installDailyTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === 'dailyImport')
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger('dailyImport').timeBased().everyDays(1).atHour(6).create();
  console.log('Daily trigger installed (06:00).');
}

/** Forgets the import position, e.g. after clearing the data tabs by hand. */
function resetImportPosition() {
  PropertiesService.getScriptProperties().deleteProperty(LAST_DAY_KEY);
}

function pendingDays_() {
  const last = PropertiesService.getScriptProperties().getProperty(LAST_DAY_KEY);
  const end = addDays_(today_(), -LAG_DAYS);
  const start = last ? addDays_(last, 1) : firstDayWithData_(end);
  const days = [];
  if (!start) return days;
  for (let day = start; day <= end; day = addDays_(day, 1)) days.push(day);
  return days;
}

/** Earliest day GSC has data for, so a first run skips the empty months before the site was added. */
function firstDayWithData_(end) {
  const rows = query_({ startDate: addDays_(today_(), -MAX_HISTORY_DAYS), endDate: end, dimensions: ['date'], rowLimit: ROW_LIMIT });
  return rows.map((row) => row.keys[0]).sort()[0] || null;
}

function importDay_(day) {
  const queryRows = fetchAll_(day, ['query', 'page', 'country', 'device']).map((row) => [
    toSheetDate_(day), ...row.keys, row.clicks, row.impressions, row.ctr, row.position,
  ]);
  const pageRows = fetchAll_(day, ['page']).map((row) => [
    toSheetDate_(day), row.keys[0], row.clicks, row.impressions, row.ctr, row.position,
  ]);
  appendRows_(QUERIES_SHEET, queryRows);
  appendRows_(PAGES_SHEET, pageRows);
  PropertiesService.getScriptProperties().setProperty(LAST_DAY_KEY, day);
  console.log(`${day}: ${queryRows.length} query rows, ${pageRows.length} page rows.`);
}

/** Pages through searchAnalytics.query until a short page comes back. */
function fetchAll_(day, dimensions) {
  const rows = [];
  for (let startRow = 0; ; startRow += ROW_LIMIT) {
    const page = query_({ startDate: day, endDate: day, dimensions, rowLimit: ROW_LIMIT, startRow, dataState: 'final' });
    rows.push(...page);
    if (page.length < ROW_LIMIT) return rows;
  }
}

function query_(body) {
  const url = `${API_BASE}${encodeURIComponent(SITE_URL)}/searchAnalytics/query`;
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  const status = response.getResponseCode();
  if (status !== 200) {
    throw new Error(`Search Console API returned ${status} for ${body.startDate}: ${response.getContentText()}`);
  }
  return JSON.parse(response.getContentText()).rows || [];
}

function appendRows_(sheetName, rows) {
  if (!rows.length) return;
  const sheet = SpreadsheetApp.getActive().getSheetByName(sheetName);
  if (!sheet) throw new Error(`Missing tab "${sheetName}" in this spreadsheet.`);
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

/** Dates are handled as 'yyyy-MM-dd' strings, which is what the API uses. */
function today_() {
  return Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
}

function addDays_(isoDay, n) {
  const date = new Date(`${isoDay}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** A Date at local midnight, so the sheet shows the same calendar day. */
function toSheetDate_(isoDay) {
  const [year, month, day] = isoDay.split('-').map(Number);
  return new Date(year, month - 1, day);
}
