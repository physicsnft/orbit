"""Update the route graph from WhatFliesWhere's public CC BY 4.0 CSV exports."""
import csv
from datetime import date
import io
import json
from pathlib import Path
import sys
import tempfile
from urllib.request import Request, urlopen

PUBLIC = Path(__file__).resolve().parent / 'public'


def rows(name, folder):
    if folder:
        raw = (Path(folder) / (name + '.csv')).read_bytes()
    else:
        request = Request(f'https://whatflieswhere.com/data/{name}.csv',
                          headers={'User-Agent': 'Orbit local route updater/1.0'})
        with urlopen(request, timeout=40) as response:
            raw = response.read()
    return csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))


def refresh(folder=None):
    airports = {}
    for r in rows('airports', folder):
        airports[r['iata']] = dict(city=r['city'] or r['name'], name=r['name'],
            cc=r['country_code'], icao=r['icao'],
            p=[float(r['longitude']),float(r['latitude'])], to={})
    dates = set()
    for r in rows('routes', folder):
        dates.add(r['as_of'])
        departure, arrival = r['from_iata'], r['to_iata']
        if arrival not in airports:
            raise ValueError(f'Unknown airport {arrival}')
        airports[departure]['to'][arrival] = int(r['distance_km'])
    count = sum(len(a['to']) for a in airports.values())
    if len(dates) != 1 or count < 30000 or len(airports)<2000:
        raise ValueError('Incomplete route export or inconsistent dates')
    stamp = date.fromisoformat(dates.pop()).isoformat()
    with tempfile.NamedTemporaryFile('w', dir=PUBLIC, delete=False) as out:
        json.dump(dict(date=stamp,airports=airports),out,separators=(',',':'),allow_nan=False)
    Path(out.name).replace(PUBLIC/'data.json')
    print(f'{stamp} · {len(airports):,} airports · {count:,} routes')


if __name__ == '__main__':
    refresh(sys.argv[1] if len(sys.argv)>1 else None)
