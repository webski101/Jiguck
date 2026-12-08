import json,urllib.request,time,collections
mk=json.load(open('markets.json'))
rows=[];fails=[]
for m in mk:
    u=f"https://api.kamino.finance/kamino-market/{m['lendingMarket']}/reserves/metrics"
    try:
        d=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"curl/8.5.0","Accept":"application/json"}),timeout=30))
        for r in d: r['_market']=m['name'];r['_mkt']=m['lendingMarket'];rows.append(r)
    except Exception as e: fails.append((m['name'],str(e)))
json.dump(rows,open('reserves.json','w'))
print(len(rows),'reserves; fails',fails[:5])
print(json.dumps(rows[0],indent=1)[:900])
agg=collections.defaultdict(lambda:{'usd':0,'mk':set(),'debt':0})
for r in rows:
    if float(r.get('maxLtv') or 0)>0:
        a=agg[(r['liquidityToken'],r['liquidityTokenMint'])]
        a['usd']+=float(r['totalSupplyUsd']);a['mk'].add(r['_market'])
big=sorted([(v['usd'],k,len(v['mk'])) for k,v in agg.items() if v['usd']>=10e6],reverse=True)
print(len(big),'collateral tokens >= $10M (incl USDC)')
for usd,k,n in big: print(f"{k[0]:12} {k[1]:46} ${usd/1e6:8.1f}M  mkts={n}")
