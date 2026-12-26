import asyncio,httpx,os
from mcp.client.streamable_http import streamable_http_client
from mcp import ClientSession
base=os.getenv('BASE','http://127.0.0.1:8011')
async def test():
    h=httpx.Client(trust_env=False,base_url=base)
    assert h.post('/mcp').status_code==401
    def headers(**p):
        return {'Authorization':'Bearer '+h.post('/api/eval/token',json=p).json()['token']}
    auth=headers(budget=5000)
    async with httpx.AsyncClient(trust_env=False,headers=auth) as client, streamable_http_client(base+'/mcp',http_client=client) as (r,w,_), ClientSession(r,w) as session:
        await session.initialize()
        tools=(await session.list_tools()).tools
        assert len(tools)==8 and all(t.outputSchema for t in tools)
        async def run(name,error=False,**args):
            result=await session.call_tool(name,args)
            assert bool(result.isError)==error,result.content[0].text[:200]
            return result.structuredContent
        print([(d['name'],d['price']) for d in (await run('search_restaurants',limit=8))['dishes']])
        await run('get_menu',restaurant_id='R001')
        await run('add_to_cart',dish_id='D0002',error=True)
        await run('add_to_cart',dish_id='D0001')
        old=(await run('preview_order'))['confirmation_id']
        await run('add_to_cart',dish_id='D0001',quantity=6)
        await run('place_order',confirmation_id=old,error=True)
        a=dict(confirmation_id=(await run('preview_order'))['confirmation_id'])
        await run('place_order',**a,error=True)
        a['second_confirmation']=True
        def post(name,args,user):
            return h.post('/api/commerce/'+name,json=args,headers=user)
        other=headers()
        assert post('place_order',a,other).status_code==400
        key=(await run('place_order',**a))['order_id']
        await run('place_order',**a,error=True)
        assert post('track_order',dict(order_id=key),other).status_code==400
        await run('track_order',order_id=key)
        assert (await run('cancel_order',order_id=key))['status']=='CANCELLED'
        assert (await run('view_cart'))['total']==0
        print('MCP checks passed')
asyncio.run(test())
