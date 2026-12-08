import json,time,urllib.request,sys
USDC="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
UA={"User-Agent":"curl/8.5.0","accept":"application/json"}
def get(u,h=None):
    return json.load(urllib.request.urlopen(urllib.request.Request(u,headers=h or UA),timeout=40))
toks=json.load(open('tokens.json'))
mints=list(toks)
# decimals
r=urllib.request.Request("https://api.mainnet-beta.solana.com",json.dumps({"jsonrpc":"2.0","id":1,"method":"getMultipleAccounts","params":[mints,{"encoding":"jsonParsed"}]}).encode(),{"content-type":"application/json",**UA})
dec={m:(a['data']['parsed']['info']['decimals'] if a else None) for m,a in zip(mints,json.load(urllib.request.urlopen(r))['result']['value'])}
cg=get("https://pro-api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses="+",".join(mints)+"&vs_currencies=usd")
def quote(m,usd,price):
    amt=int(usd/price*10**dec[m])
    try:
        d=get(f"https://lite-api.jup.ag/swap/v1/quote?inputMint={m}&outputMint={USDC}&amount={amt}&slippageBps=50")
        return {"out":int(d['outAmount'])/1e6,"impact":d.get('priceImpactPct'),"route":[s['swapInfo']['label'] for s in d['routePlan']]}
    except urllib.error.HTTPError as e:
        return {"err":e.code,"body":e.read().decode()[:120]}
    except Exception as e: return {"err":str(e)[:80]}
SIZES=[1e3,1e4,1e5,1e6,5e6]
out={}
for m,s in toks.items():
    p=(cg.get(m) or {}).get('usd')
    if not p: out[s]={"mint":m,"err":"no CG price"}; print(s,"no CG price",flush=True); continue
    res={"mint":m,"cg_price":p,"decimals":dec[m],"samples":[]}
    for k in range(2):
        row={}
        for usd in SIZES:
            row[str(int(usd))]=quote(m,usd,p); time.sleep(2.5)
        res["samples"].append(row)
    out[s]=res
    b=res["samples"][0]["1000"]
    line=[]
    for k in ["100000","1000000","5000000"]:
        l=[]
        for smp in res["samples"]:
            q=smp[k];bb=smp["1000"]
            l.append("none" if 'out' not in q or 'out' not in bb else f"{100*(1-(q['out']/int(k))/(bb['out']/1000)):.1f}%")
        line.append(f"${int(k)/1e6:g}M:{'/'.join(l)}")
    print(s,p,"base1k",b.get('out',b),line,flush=True)
    json.dump(out,open('market_all.json','w'))
