# Orbit · Direct flight explorer

Find airports that everyone in a group can reach nonstop. Choose one or more departure airports by city, airport name, or code. Orbit keeps a destination only when **every** selected airport has a nonstop route to that exact arrival airport. Different airports in the same city count separately.

Drag the globe to rotate it, scroll to zoom, and hover over a marker or result to see the city and airport name. Click or tap a destination to compare carriers, scheduled local times, operating days and aircraft where available. A **+1** arrival lands the next day.

## Compare departure days

Open a destination to compare one column per departure airport. Select **Tue** to see every listed Tuesday flight in each column. **All Days** restores the full schedules. On smaller screens, scroll horizontally to compare more airports.

- **3/3** means all three airports have a listed departure on at least one common calendar date for that weekday. **2/3** means at most two do. **?** means incomplete data.
- Orbit uses the local departure day at each airport. Overnight arrivals can fall on a different day.
- The first overlap is calculated from today using the recurring patterns and published seasonal limits. A weekday filter still shows flights from other seasons and flags any outside that first date. Holiday exceptions, cancellations and seat availability are not verified.

## Run locally

Use Python 3.10 or later and a current browser. No packages, account, API key, or build step are required.

1. Clone this repository or download and extract its ZIP.
2. Open a terminal in the folder containing this README.
3. Run `python3 start.py` on Linux or macOS, or `py start.py` on Windows.
4. Open [Orbit on your computer](http://127.0.0.1:8431/). Leave the terminal running and press **Ctrl+C** to stop.

If the port is busy, run `python3 start.py --port 9000` and open [port 9000](http://127.0.0.1:9000/). The server listens only on this computer. Use the printed numeric address for optional API lookups.

**Try it** — The initial selection is New York JFK and Vienna VIE. Search the shared destinations for ARN, then select Stockholm-Arlanda. Add or remove a departure to recalculate the intersection.

## Data freshness and privacy

- The globe and airport search use the bundled route snapshot. **About the data** shows its date. The list includes future services and may omit routes between seasons. Flights can operate on different days.
- Opening a destination requests the selected route pairs from [WhatFliesWhere](https://whatflieswhere.com/). Orbit requests public timetable pages through the local Python server, falls back to a direct browser request, and caches the results in the browser tab for up to 15 minutes. No API key is required for weekday comparisons. When the first provider returns no usable timetable, missing weekdays, or unrecognized season details, Orbit automatically checks [ZborDirect](https://zbordirect.com/en/tools/schedule) for that airport pair. Expand a departure count to see exact dates, including schedule gaps. Only dates listed in the returned calendar count toward shared departures. If neither source has a schedule, the weekday stays unknown. An Aviationstack key does not fill these gaps. Use the route links to check flight numbers and timetables when details are missing.
- Search, route matching, and the globe work offline. Detailed schedules usually need internet access. Check travel dates with the airline before booking.

### Refresh the route snapshot

Run `python3 refresh.py` and reload the page. This downloads the public airport and route CSVs, validates the combined graph, and replaces `public/data.json`. To import downloaded copies, put `airports.csv` and `routes.csv` in one folder and run `python3 refresh.py /path/to/folder`. The update does not change saved schedule examples.

### Optional current flight numbers and status

For a **Check current flights** button, supply an [Aviationstack](https://aviationstack.com/documentation) key with access to the HTTPS flights endpoint. In Bash, start Orbit with these commands.

```bash
read -rsp "Aviationstack key: " AVIATIONSTACK_KEY
echo
export AVIATIONSTACK_KEY
python3 start.py
unset AVIATIONSTACK_KEY
```

In PowerShell 7 or later, use the following commands.

```powershell
$env:AVIATIONSTACK_KEY = Read-Host "Aviationstack key" -MaskInput
py start.py
Remove-Item Env:AVIATIONSTACK_KEY
```

Reload the app after restarting. Each button click sends one airport pair to Aviationstack via the local Python server and can consume API quota. The key stays on the server. Keep it out of source files and commits. Results show matching flight numbers, status and scheduled local times when the provider returns them. An empty response can occur even for a valid scheduled route.

## Standalone HTML

Run `python3 build_offline.py` to create `Orbit.html` in the project folder. Double-click it to open without a server. Rebuild after refreshing routes or editing the app. Timetable links still need a connection. Use the Python server for automatic fallback because browser restrictions can block direct requests to ZborDirect from a standalone file. The optional key-based lookup requires `start.py`.

## Repository contents

- `public/` contains the browser app, vendored libraries, map, flags, font and route data.
- `start.py` serves the app and handles optional current-flight requests.
- `refresh.py` updates airport and route data.
- `build_offline.py` packages the app into one file.
- `test_orbit.py` runs offline checks with `python3 -m unittest`.

If Node.js is installed, run `node test_week.js` to check weekday matching and seasonal overlap. Node.js is optional for running Orbit.

The private hosted checkout, generated HTML, and optional personal timetable snapshot (`public/details.js`) are excluded by `.gitignore`. The repository runs without them. Keep these exclusions when publishing to GitHub. To share the source, publish the repository root, including the Python scripts and `public/`.

## Credits

The airport graph is adapted from [WhatFliesWhere airport data](https://whatflieswhere.com/data) and [nonstop route data](https://whatflieswhere.com/data/routes), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Orbit combines the exports into a directed JSON graph, displays selected city aliases, and uses great-circle distances. Flight-number links point to [Directflights](https://www.directflights.com/).

Geography comes from [Natural Earth](https://www.naturalearthdata.com/) via [world-atlas](https://github.com/topojson/world-atlas). The app includes [D3](https://d3js.org/), [TopoJSON Client](https://github.com/topojson/topojson-client), [flag-icons](https://github.com/lipis/flag-icons), and [Inter](https://rsms.me/inter/). Their license notices are in `public/*-license.txt` and are included in the standalone file.
