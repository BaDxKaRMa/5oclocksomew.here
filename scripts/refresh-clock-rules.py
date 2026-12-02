"""Refresh the bundled geographic zones and offsets from a local IANA tzdb."""

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo


def zone_rule(zone, start, end):
    """Return the initial offset, then transition-minute / new-offset pairs."""
    def offset(minute):
        local = datetime.fromtimestamp(minute * 60, timezone.utc).astimezone(zone)
        return int(local.utcoffset().total_seconds() / 60)

    rule = [offset(start)]
    previous = start
    while previous < end - 1:
        probe = min(previous + 1440, end - 1)
        if offset(probe) != rule[-1]:
            low, high = previous, probe
            while high - low > 1:
                middle = (low + high) // 2
                if offset(middle) == rule[-1]:
                    low = middle
                else:
                    high = middle
            rule.extend([high - start, offset(high)])
        previous = probe
    return tuple(rule)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--year', type=int, default=datetime.now(timezone.utc).year)
    parser.add_argument('--tzdir', type=Path, default=Path('/usr/share/zoneinfo'))
    options = parser.parse_args()
    start = int(datetime(options.year, 1, 1, tzinfo=timezone.utc).timestamp()) // 60
    end = int(datetime(options.year + 2, 1, 1, tzinfo=timezone.utc).timestamp()) // 60
    version = (options.tzdir / 'tzdata.zi').read_text().splitlines()[0].split()[-1]

    rule_ids = {}
    zones = []
    for line in (options.tzdir / 'zone.tab').read_text().splitlines():
        if not line or line.startswith('#'):
            continue
        country, _, name, *_ = line.split('\t')
        with (options.tzdir / name).open('rb') as source:
            rule = zone_rule(ZoneInfo.from_file(source), start, end)
        index = rule_ids.setdefault(rule, len(rule_ids))
        zones.append([name, country, index])

    lines = [
        f'// IANA tzdb {version}, public domain. https://www.iana.org/time-zones',
        f'// Generated with python3 scripts/refresh-clock-rules.py --year {options.year}',
        f'export const rulesStart = {start * 60000};',
        f'export const rulesEnd = {end * 60000};',
        '// Each rule gives the initial offset in minutes, followed by',
        '// [minute since rulesStart, new offset] pairs.',
        'export const rules = [',
        *(f'  {json.dumps(list(rule))},' for rule in rule_ids),
        '];',
        '// IANA zone identifier, territory code, rule index.',
        'export const zones = [',
        *(f'  {json.dumps(row)},' for row in zones),
        '];',
    ]
    target = Path(__file__).resolve().parents[1] / 'dist' / 'zone-rules.mjs'
    target.write_text('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
