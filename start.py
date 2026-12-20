"""Loopback-only Orbit server with optional on-demand Aviationstack requests."""
import argparse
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
            return self.send_json({"live": bool(os.getenv("AVIATIONSTACK_KEY")),
                                   "saved": (PUBLIC / "details.js").is_file()})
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
