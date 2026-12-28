"""Isolated integration tests for the new dashboard, group proposals and token management."""
import os, tempfile
from pathlib import Path
from unittest.mock import AsyncMock, patch
import httpx
from fastapi.testclient import TestClient
with tempfile.TemporaryDirectory(dir='.') as tmp:
    os.environ['DATABASE']=str(Path(tmp)/'test.db')
    os.environ.pop('DATABASE_URL',None)
    from main import app
    with TestClient(app) as c:
        def guest(**p):
            r=c.post('/api/eval/token',json=p); assert r.status_code==200
            return {'Authorization':'Bearer '+r.json()['token']}
        h=guest(diet='veg',allergens=['peanut'],budget=500)
        friend=guest(diet='veg',allergens=['peanut'],budget=500)
        outsider=guest()
        assert c.get('/system/status').json()['dishes']==3000
        assert c.post('/mcp',json={}).status_code==401
        for page in ['/','/genie','/studio','/group']:
            assert c.get(page).status_code==200
        token=c.post('/api/mcp-token',headers=h).json()['token']
        token_h={'Authorization':'Bearer '+token}
        assert c.get('/api/me',headers=token_h).json()['taste_id']==c.get('/api/me',headers=h).json()['taste_id']
        from main import digest
        sid=digest(token)[:16]
        c.delete('/api/mcp-token/'+sid,headers=outsider)
        assert c.get('/api/me',headers=token_h).status_code==200
        assert c.delete('/api/mcp-token/'+sid,headers=h).status_code==200
        assert c.get('/api/me',headers=token_h).status_code==401
        g=c.post('/api/groups',headers=h).json()['invite']
        hf={**h,'X-Group-Invite':g}; ff={**friend,'X-Group-Invite':g}
        assert c.get('/api/groups/shared',headers={**h,'X-Group-Invite':'invalid'}).status_code==404
        menu=c.get('/api/discover',headers=h).json()['dishes']
        dish=min(menu,key=lambda x:x['price'])
        for k in (hf,ff):
            r=c.put('/api/groups/shared',headers=k,json={'dish_id':dish['id'],'quantity':1})
            assert r.status_code==200,r.text
        assert c.post('/api/groups/shared/import',headers=ff,json={}).status_code==403
        r=c.post('/api/groups/shared/import',headers=hf,json={})
        assert r.status_code==200 and r.json()['items'][0]['quantity']==2,r.text
        assert c.post('/api/groups/shared/import',headers=hf,json={}).status_code==409
        assert c.get('/api/me',headers=h).json()['orders']==[]
        assert c.get('/api/me',headers=friend).json()['cart']['items']==[]
        with patch.dict(os.environ,{'GEMINI_API_KEY':'mock','GEMINI_MODEL':'mock'}),patch('httpx.AsyncClient.post',new_callable=AsyncMock) as post:
            post.return_value=httpx.Response(200,json={'choices':[{'message':{'tool_calls':[{'function':{'name':'search_restaurants','arguments':'{"query":"dosa","max_price":300}'}}]}}]},request=httpx.Request('POST','https://example.org'))
            r=c.post('/api/genie/interpret',headers=h,json={'text':'crunchy vegetarian meal'}).json()
            assert r['mode']=='llm' and r['proposal']['query']=='dosa'
            post.side_effect=httpx.ReadTimeout('mock timeout')
            assert c.post('/api/genie/interpret',headers=h,json={'text':'crunchy vegetarian meal'}).json()['mode']=='offline'
        assert c.post('/api/genie/interpret',json={'text':'dosa'}).status_code==401
print('PASS: pages, actual database check, token isolation/revocation, shared group proposals/import, model schema and fallback')
