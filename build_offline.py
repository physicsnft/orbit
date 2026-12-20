from pathlib import Path
import base64, json, re
root = Path(__file__).resolve().parent
src = root / 'public'
def uri(path, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode(path.read_bytes()).decode()
html = (src/'index.html').read_text()
for name, mime in [('favicon.ico', 'image/x-icon'), ('favicon.svg', 'image/svg+xml')]:
    html = html.replace('href="' + name + '"', 'href="' + uri(src/name, mime) + '"')
css = (src/'style.css').read_text().replace('inter.woff2', uri(src/'inter.woff2','font/woff2'))
html = html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
data = json.loads((src/'data.json').read_text())
flags = {a['cc'] for a in data['airports'].values()}
icons = {cc:uri(src/'flags'/(cc.lower()+'.svg'),'image/svg+xml') for cc in flags}
payload = json.dumps([data,json.loads((src/'world.json').read_text())], separators=(',',':')).replace('<',r'\u003c')
app = (src/'app.js').read_text().replace("Promise.all(['data','world'].map(x=>d3.json(x+'.json')))",'Promise.resolve('+payload+')')
app = 'const offlineFlags='+json.dumps(icons)+';\n'+app.replace("flags/'+a.cc.toLowerCase()+'.svg","'+offlineFlags[a.cc]+'")
assert 'd3.json(' not in app and 'flags/' not in app
html = html.replace('<script src="app.js">','<script src="details.js"></script><script src="app.js">')
for name in ['d3.js','topo.js','week.js','details.js','app.js']:
    js = app if name=='app.js' else ((src/name).read_text() if (src/name).exists() else '')
    assert '</script' not in js.lower()
    html = html.replace(f'<script src="{name}"></script>', '<script>\n'+js+'\n</script>')
licenses = '\n'.join(p.name+'\n'+p.read_text() for p in sorted(src.glob('*-license.txt')))
html = html.replace('</body>', '<script type="text/plain">'+licenses+'</script></body>')
(root/'Orbit.html').write_text(html)
