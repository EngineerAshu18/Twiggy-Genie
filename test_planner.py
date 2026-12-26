"""Offline tests for the optional semantic search boundary."""
import asyncio, httpx, os
from unittest.mock import patch, AsyncMock
from planner import Prompt, suggest

async def check():
    query=Prompt(text='something crunchy')
    with patch.dict(os.environ,{'GEMINI_API_KEY':'test-value','GEMINI_MODEL':'example'}):
        with patch('httpx.AsyncClient.post',new_callable=AsyncMock) as post:
            for name,args,expected in [
                ('search_restaurants','{"query":"dosa","max_price":300}',True),
                ('place_order','{"query":"dosa"}',False),
                ('search_restaurants','{"query":"dosa","max_price":-1}',False),
                ('search_restaurants','invalid',False)
            ]:
                fn={'name':name,'arguments':args}
                post.return_value=httpx.Response(200,json={'choices':[{'message':{'tool_calls':[{'function':fn}]}}]},request=httpx.Request('POST','https://example.org/'))
                result=await suggest(query)
                assert bool(result)==expected
                if expected: assert result.query=='dosa' and result.max_price==300
            post.side_effect=httpx.ReadTimeout('timeout')
            assert await suggest(query)=={}
    print('Mock provider: valid search, unsafe tool rejection, invalid arguments and timeout passed')
asyncio.run(check())
