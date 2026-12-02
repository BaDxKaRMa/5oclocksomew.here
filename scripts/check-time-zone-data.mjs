import { readFileSync } from 'node:fs';
import { rulesStart, rulesEnd, tzdbVersion } from '../dist/zone-rules.mjs';

const latest = readFileSync(process.argv[2], 'utf8').trim();
if (!/^\d{4}[a-z]+$/.test(latest)) throw new Error('Unexpected version in the IANA response.');

const now = Date.now();
const end = new Date(rulesEnd).toISOString().slice(0, 10);
const daysRemaining = Math.floor((rulesEnd - now) / 86_400_000);
console.log(`Bundled tzdb ${tzdbVersion}; IANA ${latest}; coverage ends ${end} UTC (${daysRemaining} whole days remaining).`);
if (latest !== tzdbVersion) {
  console.error(`Review IANA release ${latest} and regenerate the bundled rules.`);
  process.exitCode = 1;
}
if (now < rulesStart || daysRemaining < 90) {
  console.error('Refresh the data window to cover today and at least the next 90 days.');
  process.exitCode = 1;
}
