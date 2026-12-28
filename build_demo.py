"""Export a separate static demo that does not connect to any production account."""
import os, sys, shutil, json
from pathlib import Path
os.environ.pop('DATABASE_URL', None)
os.environ['DATABASE']=':memory:'
import subprocess
subprocess.run([sys.executable,"make_atlas.py"],check=True)
from main import centers, dishes, detail, Profile

out=Path(sys.argv[1] if len(sys.argv)>1 else 'dist')
web=out/'web'
web.mkdir(exist_ok=True, parents=True)
for f in ('shop.css','shop.mjs','search.mjs'):
    shutil.copyfile('web/'+f, web/f)
shutil.copytree('web/assets',web/'assets',dirs_exist_ok=True)
shutil.copyfile('preview.mjs',web/'service.mjs')
html_source=Path('web/index.html').read_text()
import re
html_source=re.sub(r'<section class="genie-entry".*?</section>','<section class="genie-entry"><div><h2>Genie requires the running server.</h2><p>Start FastAPI to use AI ordering and MCP. This file is an offline storefront demo.</p></div></section>',html_source,flags=re.S)
html_source=re.sub(r'<a[^>]*href="/(?:genie|studio|group)"[^>]*>.*?</a>','',html_source)
(out/'index.html').write_text(html_source)
shutil.copyfile("web/india.html",web/"india.html")
menus={}
for city in centers:
    p=Profile(city=city,diet='nonveg').model_dump()
    menus[city]=[]
    for x in dishes.values():
        try: menus[city].append(detail(p,x).model_dump())
        except ValueError: pass
(web/'menus.json').write_text(json.dumps(menus,separators=(',',':')))

# Bundle the very same files into a portable, dependency-free HTML for local review.
if len(sys.argv)>2:
    from base64 import b64encode
    def data_uri(name):
        ext=name.split('.')[-1]
        mime={'svg':'image/svg+xml','woff':'font/woff','webp':'image/webp'}[ext]
        return 'data:'+mime+';base64,'+b64encode((web/'assets'/name).read_bytes()).decode()
    css=(web/'shop.css').read_text().replace('url(assets/hero.webp)','url('+data_uri('hero.webp')+')')
    for file in (web/'assets').glob('*.woff'):
        css=css.replace('url(assets/'+file.name+')','url('+data_uri(file.name)+')')
    service=(web/'service.mjs').read_text().replace('export ','').replace("await (await fetch('/web/menus.json')).json()",json.dumps(menus,separators=(',',':')))
    module='const service=(()=>{'+service+'\nreturn {demo,signedIn,account,suggest,me,load,profile,bag,call,track}})();\n'
    module+=(web/'search.mjs').read_text().replace('export ','')
    module+='\n'+(web/'shop.mjs').read_text().split('\n',2)[2]
    for i in range(3):
        css+='\n:root{--sheet'+str(i)+':url('+data_uri(str(i)+'.webp')+')}'
    module=module.replace("url(/web/assets/'+Math.floor(i/16)+'.webp)", "var(--sheet'+Math.floor(i/16)+')")
    html=re.sub(r'/web/india.html(?:\?[^"]*)?', "#explore",(out/'index.html').read_text()).replace('/web/assets/twig.svg',data_uri('twig.svg'))
    html=html.replace('<link rel="preload" href="/web/assets/hero.webp" as="image">','')
    html=re.sub(r'<link rel="stylesheet" href="/web/shop.css(?:\?[^"]*)?">',lambda _: '<style>'+css+'</style>',html)
    html=re.sub(r'<script type="module" src="/web/shop.mjs(?:\?[^"]*)?"></script>',lambda _: '<script type="module">'+module.replace('</script','<\\/script')+'</script>',html)
    licenses='\n'.join(f.read_text() for f in sorted((web/'assets').glob('*OFL.txt')))
    atlas=Path('dist/discovery.html').read_bytes()
    html=html.replace('</body>','<script type="application/octet-stream" id="discoveryData">'+b64encode(atlas).decode()+'</script></body>')
    Path(sys.argv[2]).write_text(html.replace('</body>', '<!--\n'+licenses+'\n--></body>'))
