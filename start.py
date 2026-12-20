"""Loopback-only Orbit server with optional on-demand Aviationstack requests."""
import argparse
import datetime
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.request import urlopen, Request

PUBLIC = Path(__file__).resolve().parent / "public"


def current_flights(origin, destination, key):
    params = urlencode(dict(access_key=key, dep_iata=origin, arr_iata=destination))
    url = "https://api.aviationstack.com/v1/flights?" + params
    with urlopen(Request(url, headers={"Accept": "application/json"}), timeout=12) as res:
        data = json.load(res)["data"]
    rows = []
    for item in data:
        dep, arr = item["departure"], item["arrival"]
        if (dep.get("iata"), arr.get("iata")) != (origin, destination):
            continue
        rows.append(dict(number=item["flight"].get("iata"), airline=item["airline"].get("name"),
                         status=item.get("flight_status"), departure=dep.get("scheduled"),
                         arrival=arr.get("scheduled")))
    return rows


def timetable(origin, destination=None):
    """Fetch only the provider's public airport or route page, never a user URL."""
    url = 'https://whatflieswhere.com/from/' + origin.lower()
    if destination:
        url += '/to/' + destination.lower()
    request = Request(url, headers={'User-Agent': 'Orbit local flight explorer/1.0'})
    with urlopen(request, timeout=9) as response:
        html = response.read(2_000_000).decode('utf-8')
        overview = response.geturl().rstrip('/') == url.split('/to/')[0]
    # Return JSON so the remote HTML is never served as a local web page.
    return {'html': html, 'overview': overview}


def calendar_rows(html):
    """Combine equivalent timetable entries, retaining every operating date."""
    script = re.search(r"""<script\b[^>]*\bid=["']schedule-calendar-lines["'][^>]*>(.*?)</script>""",
                       html, re.I | re.S)
    if not script:
        return []
    groups = {}
    for line in json.loads(script[1]):
        if not isinstance(line, dict) or not isinstance(line.get('mask'), dict):
            continue
        key = tuple(str(line.get(name) or '') for name in ('airline','number','dep','arr','dur'))
        if not key[2] or not key[3] or not any(key[:2]):
            continue
        for month, flags in line['mask'].items():
            if not re.fullmatch(r'\d{4}-\d{2}', month) or not isinstance(flags, str):
                continue
            for day, bit in enumerate(flags[:31], 1):
                if bit == '1':
                    try:
                        date = datetime.date.fromisoformat(f'{month}-{day:02d}')
                    except ValueError:
                        continue
                    groups.setdefault(key, set()).add(date.isoformat())
    return [dict(airline=a, number=n, departure=dep, arrival=arr, duration=dur, dates=sorted(dates))
            for (a,n,dep,arr,dur), dates in sorted(groups.items(), key=lambda item:item[0][2])]


def alternative(origin, destination):
    url = f'https://zbordirect.com/en/tools/schedule/{origin}/{destination}'
    request = Request(url, headers={'User-Agent': 'Orbit local flight explorer/1.0'})
    with urlopen(request, timeout=9) as response:
        if response.geturl().rstrip('/').upper() != url.upper():
            return []
        return calendar_rows(response.read(4_000_000).decode('utf-8'))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC), **kwargs)

    def send_json(self, data, status=200):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/config":
            return self.send_json({"timetables": True, "live": bool(os.getenv("AVIATIONSTACK_KEY")),
                                   "saved": (PUBLIC / "details.js").is_file()})
        match = re.fullmatch(r"/api/timetable/([A-Z]{3})(?:-([A-Z]{3}))?", self.path)
        fallback = re.fullmatch(r"/api/calendar/([A-Z]{3})-([A-Z]{3})", self.path)
        if match or fallback:
            hosts = {f"{name}:{self.server.server_port}" for name in ("127.0.0.1", "localhost")}
            if self.headers.get("Host") not in hosts or self.headers.get("X-Orbit") != "schedule":
                return self.send_json({}, 403)
            try:
                result = alternative(*fallback.groups()) if fallback else timetable(*match.groups())
            except (OSError, ValueError, TypeError):
                return self.send_json({}, 502)
            return self.send_json(result)
        super().do_GET()

    def do_POST(self):
        match = re.fullmatch(r"/api/flights/([A-Z]{3})-([A-Z]{3})", self.path)
        host = f"127.0.0.1:{self.server.server_port}"
        if (not match or self.headers.get("Host") != host or
                self.headers.get("Origin") != "http://" + host or
                self.headers.get("X-Orbit") != "lookup"):
            return self.send_json({}, 403)
        key = os.getenv("AVIATIONSTACK_KEY")
        if not key:
            return self.send_json({}, 503)
        try:
            rows = current_flights(*match.groups(), key)
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            return self.send_json({}, 502)
        self.send_json(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8431)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        print(f"Orbit is running at http://127.0.0.1:{server.server_port}/  (Ctrl+C to stop)", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
