import json,urllib.request,collections,time
B="https://pro-api.coingecko.com/api/v3"
def g(p):
    try: return json.load(urllib.request.urlopen(urllib.request.Request(B+p,headers={"User-Agent":"curl/8.5.0","accept":"application/json"}),timeout=40))
    except Exception as e: return {"_err":str(e)[:80]}
rows=json.load(open('reserves.json'))
agg=collections.defaultdict(float);sym={}
for r in rows:
    if float(r['maxLtv'] or 0)>0: agg[r['liquidityTokenMint']]+=float(r['totalSupplyUsd']);sym[r['liquidityTokenMint']]=r['liquidityToken']
mints=[m for m,v in sorted(agg.items(),key=lambda x:-x[1]) if v>=10e6 and sym[m]!='USDC']
json.dump({m:sym[m] for m in mints},open('tokens.json','w'))
print(len(mints),"tokens")
multi=g("/onchain/networks/solana/tokens/multi/"+",".join(mints)+"?include=top_pools")
byaddr={d['attributes']['address']:d['attributes'] for d in multi.get('data',[])}
print("multi err" if '_err' in multi else f"multi returned {len(byaddr)}", multi.get('_err',''))
for m in mints:
    a=byaddr.get(m)
    if not a: print(f"{sym[m]:10} NO ONCHAIN RECORD"); continue
    print(f"{sym[m]:10} price={a.get('price_usd')} reserve=${float(a.get('total_reserve_in_usd') or 0)/1e6:.2f}M vol24=${float((a.get('volume_usd') or {}).get('h24') or 0)/1e6:.2f}M cg_id={a.get('coingecko_coin_id')}")
