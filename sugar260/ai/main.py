"""Optional, independent analytics service. No model calls or network access."""
from collections import defaultdict
from math import isfinite
from typing import Literal
from fastapi import FastAPI
from pydantic import BaseModel, Field
app=FastAPI(title="Sugar260 analytics",docs_url=None,redoc_url=None)
class Quote(BaseModel):
    dataset: Literal["ex-mill","wholesale","retail","spot","london","new-york"]
    grade: str=Field(max_length=100)
    unit: str=Field(max_length=100)
    price: float=Field(gt=0,allow_inf_nan=False)
    date: str|None=Field(default=None,max_length=10)
    season: str|None=Field(default=None,max_length=20)
    tax: str|None=Field(default=None,max_length=100)
class Request(BaseModel):
    records: list[Quote]=Field(min_length=1,max_length=5000)
@app.get("/health")
def health():
    return {"ok":True,"service":"sugar260","model_connected":False}
@app.post("/analytics/summary")
def summary(request:Request):
    groups=defaultdict(list)
    for r in request.records:
        groups[(r.dataset,r.date,r.grade,r.unit,r.season,r.tax)].append(r.price)
    return {"model_generated":False,"groups":[{"dataset":k[0],"date":k[1],"grade":k[2],"unit":k[3],"season":k[4],"tax":k[5],"count":len(v),"min":min(v),"max":max(v),"mean":sum(x/len(v) for x in v)} for k,v in groups.items()]}
