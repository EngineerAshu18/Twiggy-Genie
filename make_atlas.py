import json,base64,os
os.environ.pop("DATABASE_URL",None)
os.environ["DATABASE"]=":memory:"
from pathlib import Path as P
regions=[[s,c.split(','),d.split(',')] for s,c,d in [line.split('|') for line in P('web/regions.txt').read_text().splitlines()]]
places=json.loads(P('web/places.json').read_text())
assert len(regions)==36
print(len(set(d for s,c,ds in regions for d in ds)),sum(len(c) for s,c,d in regions),sum(len(v) for v in places.values()),sum(bool(v) for v in places.values()))
html=P('atlas.template').read_text().replace('CATALOG',json.dumps([regions,places]).replace('<','\\u003c'))
html=html.replace('SHEETS',json.dumps([f'assets/foods{i}.webp' for i in range(13)]))
points=[[c,s,*map(float,pair.split(','))] for (s,cs,_),line in zip(regions,P('coords').read_text().splitlines(),strict=True) for c,pair in zip(cs,line.split(),strict=True)]
html=html.replace('TASTE_CODE',P('taste.js').read_text())
html=html.replace("PREMIUM" ,P("premium.js").read_text().replace("COORDS",json.dumps(points)))
from main import demo_menu
html=html.replace('COMPARE_JS',P('compare.js').read_text().replace('MENU_DATA',json.dumps(demo_menu).replace('<',r'\u003c')))
P('web/india.html').write_text(html)
for file in P('web/assets').iterdir():
    name='assets/'+file.name
    if name in html:
        mime={'.webp':'image/webp','.woff':'font/woff','.svg':'image/svg+xml'}[file.suffix]
        html=html.replace(name,'data:'+mime+';base64,'+base64.b64encode(file.read_bytes()).decode())
assert 'assets/' not in html
licenses=''.join('<!--'+file.read_text()+'-->' for file in P('web/assets').glob('*OFL.txt'))
P('dist').mkdir(exist_ok=True)
P('dist/discovery.html').write_text(html+licenses)
