"""Optional semantic fallback. Only read-only searches are permitted."""
import os
from typing import Literal
import httpx
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException

router=APIRouter()
class Prompt(BaseModel):
    text:str=Field(min_length=1,max_length=400)

class Search(BaseModel):
    query:str=Field('',max_length=60)
    cuisine:Literal['','Chinese','South Indian','North Indian','Seafood','Healthy','Desserts','Street Food','Biryani']=''
    max_price:int=Field(100000,ge=1,le=100000)
    max_eta_minutes:int=Field(999,ge=1,le=999)
    min_spice:int=Field(1,ge=1,le=5)
    max_spice:int=Field(5,ge=1,le=5)

@router.post('/api/suggest')
async def suggest(prompt:Prompt):
    key=os.getenv('GEMINI_API_KEY')
    if key:
        url='https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
        model=os.getenv('GEMINI_MODEL')
        if not model: return {}
    else:
        url=os.getenv('PLANNER_URL')
        if not url: return {}
        key=os.getenv('PLANNER_KEY')
        model=os.getenv('PLANNER_MODEL','local')
    headers={'Authorization':'Bearer '+key} if key else {}
    payload=dict(model=model,temperature=0,
        messages=[dict(role='system',content='Interpret a food request in English or Hindi. Use search_restaurants for concrete food interests only. Query must be English dish keywords. Leave query empty for cuisine-only requests. Never order or change profile.'),
                  dict(role='user',content=prompt.text)],
        tools=[{'type':'function','function':dict(name='search_restaurants',description='Find matching dishes',parameters=Search.model_json_schema())}])
    try:
        async with httpx.AsyncClient(timeout=4,trust_env=False) as client:
            res=await client.post(url,json=payload,headers=headers)
            res.raise_for_status()
            fn=res.json()['choices'][0]['message']['tool_calls'][0]['function']
            if fn['name']!='search_restaurants': return {}
            args=Search.model_validate_json(fn['arguments'])
            return args if args.query or args.cuisine else {}
    except (httpx.HTTPError,KeyError,IndexError,TypeError,ValueError,AttributeError): return {}
