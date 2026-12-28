"""Offline tests for the optional semantic search boundary."""
import asyncio, httpx, os
from unittest.mock import patch, AsyncMock
from planner import Prompt, suggest, interpret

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
            # Conversation and unsupported tool calls remain read-only.
            post.return_value=httpx.Response(200,json={'choices':[{'message':{'tool_calls':[{'function':{'name':'conversation','arguments':'{"reply":"Hello! How are you?"}'}}]}}]},request=httpx.Request('POST','https://example.org/'))
            result=await interpret(Prompt(text='How are you?',previous='Hello',previous_reply='Hi there'))
            assert result['mode']=='llm' and result['reply']=='Hello! How are you?' and result['proposal'] is None
            assert await suggest(query)=={}
            post.return_value=httpx.Response(200,json={'choices':[{'message':{'content':'Nice to meet you.'}}]},request=httpx.Request('POST','https://example.org/'))
            assert (await interpret(query))['reply']=='Nice to meet you.'
            post.return_value=httpx.Response(200,json={'choices':[{'message':{'tool_calls':[{'function':{'name':'place_order','arguments':'{}'}}]}}]},request=httpx.Request('POST','https://example.org/'))
            assert (await interpret(query))['mode']=='offline'
            post.side_effect=httpx.ReadTimeout('timeout')
            assert await suggest(query)=={}
    print('Mock provider: valid search, unsafe tool rejection, invalid arguments and timeout passed')
asyncio.run(check())
