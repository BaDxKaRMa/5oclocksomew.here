import { featuredZones, cityLabels } from './locations.mjs';
import { rules, rulesStart, rulesEnd, zones } from './zone-rules.mjs';

const SECOND = 1000;
const DAY = 24 * 60 * 60 * SECOND;
const FIVE_PM = 17 * 60 * 60 * SECOND;

const regionNames = new Intl.DisplayNames('en', { type: 'region' });
const localTimeDisplay = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true,
});
const fallbackFormatters = new Map();
const dayCache = new Map();
const ranks = new Map(featuredZones.map((zone, index) => [zone, index]));
const ruleByZone = new Map(zones.map(([zone, , rule]) => [zone, rules[rule]]));
const places = zones.map(([zone, countryCode]) => ({
  zone, countryCode, country: regionNames.of(countryCode),
  city: cityLabels[zone] ?? zone.slice(zone.lastIndexOf('/') + 1).replaceAll('_', ' '),
})).sort((a, b) =>
  (ranks.get(a.zone) ?? zones.length) - (ranks.get(b.zone) ?? zones.length));

function wallTime(zone, at) {
  const rule = ruleByZone.get(zone);
  if (rule && at >= rulesStart && at < rulesEnd) {
    const elapsed = (at - rulesStart) / 60000;
    let offset = rule[0];
    for (let i = 1; i < rule.length && rule[i] <= elapsed; i += 2) {
      offset = rule[i + 1];
    }
    return withinDay(at + offset * 60000);
  }

  if (!fallbackFormatters.has(zone)) {
    try {
      fallbackFormatters.set(zone, new Intl.DateTimeFormat('en-GB-u-nu-latn', {
        timeZone: zone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
      }));
    } catch (error) {
      // An older device may lack a zone introduced by a newer IANA release.
      if (!(error instanceof RangeError)) throw error;
      fallbackFormatters.set(zone, null);
    }
  }
  const formatter = fallbackFormatters.get(zone);
  if (!formatter) return NaN;
  const [hour, minute, second] = formatter.format(at).split(':').map(Number);
  return ((hour * 60 + minute) * 60 + second) * SECOND;
}

function withinDay(milliseconds) {
  return ((milliseconds % DAY) + DAY) % DAY;
}

function dayEvents(start) {
  if (dayCache.has(start)) return dayCache.get(start);
  const events = new Map();
  for (const place of places) {
    // Both ends of this UTC day can have different offsets. Try the local
    // 17:00 under each and check the wall clock at the resulting instant.
    const openingOffset = wallTime(place.zone, start);
    if (!Number.isFinite(openingOffset)) continue;
    const closingOffset = withinDay(wallTime(place.zone, start + DAY - SECOND) + SECOND);
    const offsets = openingOffset === closingOffset ? [openingOffset] : [openingOffset, closingOffset];
    for (const offset of offsets) {
      const at = start + withinDay(FIVE_PM - offset);
      if (offsets.length > 1 && wallTime(place.zone, at) !== FIVE_PM) continue;
      if (!events.has(at)) events.set(at, { at, place, places: [] });
      events.get(at).places.push(place);
    }
  }
  if (!events.size) throw new Error('No geographic time zones are available.');
  const ordered = [...events.values()].sort((a, b) => a.at - b.at);
  if (dayCache.size >= 3) dayCache.delete(dayCache.keys().next().value);
  dayCache.set(start, ordered);
  return ordered;
}

/** Distinct local 5 PM arrivals strictly after the supplied instant. */
export function upcomingPours(now = Date.now(), count = 4) {
  const instant = new Date(now).getTime();
  if (!Number.isFinite(instant) || !Number.isSafeInteger(count) || count < 0) {
    throw new RangeError('Expected a valid instant and a nonnegative event count.');
  }
  const result = [];
  let start = Math.floor(instant / DAY) * DAY;
  while (result.length < count) {
    for (const event of dayEvents(start)) {
      if (event.at > instant) result.push(event);
      if (result.length === count) break;
    }
    start += DAY;
  }
  return result;
}

/** Feature the current 17:00 minute through its final millisecond, then the next arrival. */
export function pourSchedule(now = Date.now()) {
  const instant = new Date(now).getTime();
  // upcomingPours uses a strict cutoff, so 17:01 excludes the completed round.
  const [event, ...following] = upcomingPours(instant - 60_000, 4);
  return { event, following, isFive: event.at <= instant };
}

export function formatLocalTime(at, zone) {
  return localTimeDisplay.format(wallTime(zone, new Date(at).getTime()));
}
