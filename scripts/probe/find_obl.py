import json,urllib.request,base64
M="47tfyEG9SsdEnUm9cw5kY9BXngQGqu3LBoop9j5uTAv8"
ALPH="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
def b58(b):
    n=int.from_bytes(b,'big');s=''
    while n: n,r=divmod(n,58);s=ALPH[r]+s
    return '1'*(len(b)-len(b.lstrip(b'\0')))+s
def rpc(m,p):
    r=urllib.request.Request("https://api.mainnet-beta.solana.com",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}).encode(),{"content-type":"application/json","User-Agent":"curl/8.5.0"})
    return json.load(urllib.request.urlopen(r,timeout=120))
r=rpc("getProgramAccounts",["KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD",{"encoding":"base64","dataSlice":{"offset":64,"length":32},"filters":[{"dataSize":3344},{"memcmp":{"offset":32,"bytes":M}}]}])
if 'error' in r: print(r['error']); raise SystemExit
res=r['result']; print(len(res),'obligations in ONyc market')
owners=[(a['pubkey'],b58(base64.b64decode(a['account']['data'][0]))) for a in res]
json.dump(owners,open('onyc_obligations.json','w'))
print(owners[:5])
