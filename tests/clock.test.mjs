import assert from 'node:assert/strict';
import test from 'node:test';
import { createVisitorTimeFormatter, formatLocalTime, pourSchedule, upcomingPours } from '../dist/clock.mjs';

test('keeps the destination live for the entire 5:00 minute, then features the next round', () => {
  const five = Date.parse('2026-01-15T11:15:00Z');
  const next = Date.parse('2026-01-15T11:30:00Z');
  const before = pourSchedule(five - 1);
  assert.equal(before.isFive, false);
  assert.equal(before.event.at, five);
  for (const elapsed of [0, 1, 5800, 30_000, 59_999]) {
    const { event, following, isFive } = pourSchedule(five + elapsed);
    assert.equal(isFive, true);
    assert.equal(event.place.city, 'Kathmandu');
    assert.equal(event.at, five);
    assert.equal(following.length, 3);
    assert.equal(following[0].at, next);
    assert.ok(following.every(item => item.at > five + elapsed));
  }
  const after = pourSchedule(five + 60_000);
  assert.equal(after.isFive, false);
  assert.equal(after.event.at, next);
  assert.deepEqual(after.following, upcomingPours(next, 3));
});

test('opening mid-minute after UTC midnight discovers the live round and its tied places', () => {
  const midnight = Date.parse('2027-01-01T00:00:00Z');
  const live = pourSchedule(midnight + 42_123);
  assert.equal(live.event.at, midnight);
  assert.equal(live.isFive, true);
  assert.ok(live.event.places.length > 1);
  assert.equal(pourSchedule(midnight + 60_000).isFive, false);
});

test('counts down to the next quarter-hour or half-hour arrival and rolls over once', () => {
  const at = Date.parse('2026-01-15T11:15:00Z');
  const [nepal, india] = upcomingPours(at - 1, 2);
  assert.equal(nepal.at, at);
  assert.equal(nepal.place.city, 'Kathmandu');
  assert.equal(nepal.place.country, 'Nepal');
  assert.equal(india.at, Date.parse('2026-01-15T11:30:00Z'));
  assert.ok(india.places.some(place => place.zone === 'Asia/Kolkata'));
  assert.equal(upcomingPours(at, 1)[0].at, india.at);
});

test('a single simultaneous event covers both sides of the date line', () => {
  const at = Date.parse('2026-01-15T03:00:00Z');
  const [event] = upcomingPours(at - 1, 1);
  assert.equal(event.at, at);
  const zones = event.places.map(place => place.zone);
  assert.ok(zones.includes('Pacific/Kiritimati'));
  assert.ok(zones.includes('Pacific/Honolulu'));
  assert.equal(new Set(zones).size, zones.length);
});

test('uses the offset in force at the pour on daylight-saving transition days', () => {
  for (const [at, zone] of [
    ['2026-03-07T22:00:00Z', 'America/New_York'],
    ['2026-03-08T21:00:00Z', 'America/New_York'],
    ['2026-11-01T22:00:00Z', 'America/New_York'],
    ['2026-04-05T06:30:00Z', 'Australia/Lord_Howe'],
    ['2026-10-04T06:00:00Z', 'Australia/Lord_Howe'],
    ['2026-01-15T03:15:00Z', 'Pacific/Chatham'],
    ['2026-07-15T04:15:00Z', 'Pacific/Chatham'],
    ['2026-07-15T08:15:00Z', 'Australia/Eucla'],
  ]) {
    const midnight = Date.parse(at.slice(0, 10) + 'T00:00:00Z');
    const matches = upcomingPours(midnight - 1, 55).filter(event =>
      event.at < midnight + 86400000 && event.places.some(place => place.zone === zone));
    assert.deepEqual(matches.map(event => event.at), [Date.parse(at)], zone);
  }
});

test('gives a strictly ordered queue across UTC midnight with live local times', () => {
  const now = Date.parse('2026-12-31T23:59:59.999Z');
  const events = upcomingPours(now, 5);
  assert.equal(events.length, 5);
  assert.equal(events[0].at, now + 1);
  let last = now;
  for (const event of events) {
    assert.ok(event.at > last);
    for (const place of event.places) {
      assert.match(formatLocalTime(event.at, place.zone), /^5:00\sPM$/);
    }
    last = event.at;
  }
});

test('recent civil-time changes are reflected in both the event and the display', () => {
  for (const [timestamp, zone] of [
    ['2026-12-02T21:00:00Z', 'America/Havana'],
    ['2026-12-03T00:00:00Z', 'America/Vancouver'],
  ]) {
    const at = Date.parse(timestamp);
    const [round] = upcomingPours(at - 1, 1);
    assert.equal(round.at, at);
    assert.ok(round.places.some(place => place.zone === zone));
    assert.match(formatLocalTime(at - 1, zone), /^4:59\sPM$/);
    assert.match(formatLocalTime(at, zone), /^5:00\sPM$/);
  }
});

test('dates outside the bundled range fall back to the runtime timezone rules', () => {
  const at = Date.parse('2030-07-15T11:15:00Z');
  const [event] = upcomingPours(at - 1, 1);
  assert.equal(event.at, at);
  assert.equal(event.place.zone, 'Asia/Kathmandu');
  assert.match(formatLocalTime(at, event.place.zone), /^5:00\sPM$/);
});

test('visitor labels use bundled Havana rules for both current and legacy zone names', () => {
  const at = Date.parse('2026-12-02T21:00:00Z');
  for (const zone of ['America/Havana', 'Cuba']) {
    const label = createVisitorTimeFormatter(zone)(at);
    assert.match(label.time, /^5:00\sPM$/);
    assert.match(label.dateTime, /^Wed, Dec 2, 5:00\sPM UTC−04:00$/);
    assert.equal(label.zoneLabel, 'UTC−04:00');
  }
});

test('visitor calendar rolls across midnight and uses the offset at each arrival', () => {
  const cases = [
    ['Pacific/Kiritimati', '2026-12-31T12:00:00Z', /^Fri, Jan 1, 2:00\sAM UTC\+14:00$/],
    ['Pacific/Honolulu', '2026-01-01T08:00:00Z', /^Wed, Dec 31, 10:00\sPM UTC−10:00$/],
    ['Asia/Katmandu', '2026-12-02T21:00:00Z', /^Thu, Dec 3, 2:45\sAM UTC\+05:45$/],
    ['US/Eastern', '2026-03-08T06:59:00Z', /^Sun, Mar 8, 1:59\sAM UTC−05:00$/],
    ['US/Eastern', '2026-03-08T07:00:00Z', /^Sun, Mar 8, 3:00\sAM UTC−04:00$/],
  ];
  for (const [zone, instant, expected] of cases) {
    assert.match(createVisitorTimeFormatter(zone)(Date.parse(instant)).dateTime, expected, zone);
  }
});

test('UTC, fixed offsets and dates outside the data window use the visitor’s native formatter', () => {
  const cases = [
    ['UTC', '2026-12-02T21:00:00Z'],
    ['Etc/GMT+5', '2026-12-02T21:00:00Z'],
    ['America/Havana', '2030-12-02T21:00:00Z'],
  ];
  for (const [timeZone, instant] of cases) {
    const at = Date.parse(instant);
    const native = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
    assert.equal(createVisitorTimeFormatter(timeZone)(at).time, native.format(at), timeZone);
  }
});
