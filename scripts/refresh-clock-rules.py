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
    parser.add_argument('--year', type=int, default=datetime.now(timezone.utc).year,
                        help='first UTC calendar year to include (default: current year)')
    parser.add_argument('--years', type=int, default=2,
                        help='number of consecutive UTC calendar years to include (default: 2)')
    parser.add_argument('--tzdir', type=Path, default=Path('/usr/share/zoneinfo'))
    options = parser.parse_args()
    if options.years < 1:
        parser.error('--years must be a positive integer')
    if options.year < 1 or options.year + options.years > datetime.max.year:
        parser.error('the start and end of the data window must be representable calendar years')
    start = int(datetime(options.year, 1, 1, tzinfo=timezone.utc).timestamp()) // 60
    end = int(datetime(options.year + options.years, 1, 1, tzinfo=timezone.utc).timestamp()) // 60
    source_lines = (options.tzdir / 'tzdata.zi').read_text().splitlines()
    version = source_lines[0].split()[-1]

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

    # Browsers can return legacy names (e.g. Cuba or Asia/Calcutta) for the
    # visitor's zone. Resolve them without adding duplicate destinations.
    names = {name for name, _, _ in zones}
    aliases = {}
    for line in source_lines:
        words = line.split()
        if words and words[0] in ('L', 'Link'):
            target, alias = words[1:3]
            if target in names and alias not in names:
                aliases[alias] = target

    lines = [
        f'// IANA tzdb {version}, public domain. https://www.iana.org/time-zones',
        f'// Generated with python3 scripts/refresh-clock-rules.py --year {options.year} --years {options.years}',
        f'export const tzdbVersion = {json.dumps(version.partition("-")[0])};',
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
        'export const zoneAliases = {',
        *(f'  {json.dumps(alias)}: {json.dumps(target)},' for alias, target in sorted(aliases.items())),
        '};',
    ]
    target = Path(__file__).resolve().parents[1] / 'dist' / 'zone-rules.mjs'
    target.write_text('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
