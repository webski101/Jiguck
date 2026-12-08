const {Connection,PublicKey,TransactionInstruction,TransactionMessage,VersionedTransaction}=require('@solana/web3.js');
const c=new Connection('https://api.mainnet-beta.solana.com','confirmed');
const PROG=new PublicKey('onreuGhHHgVzMWSkj2oQDLDtvvGvoepBPkqyaubFcwe');
const ONYC=new PublicKey('5Y8NV33Vv7WbnLfq3zBcKSdYPrk7g2KoiQoe7M2tcxp5');
const USDG=new PublicKey('2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH');
const ATA=new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
const pda=(s)=>PublicKey.findProgramAddressSync(s,PROG)[0]; const b=(s)=>Buffer.from(s);
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const state=pda([b('state')]),ms=pda([b('market_stats')]),rva=pda([b('redemption_offer_vault_authority')]);
 const tp=(await c.getAccountInfo(USDG)).owner;
 const offer=pda([b('offer'),USDG.toBuffer(),ONYC.toBuffer()]),roff=pda([b('redemption_offer'),ONYC.toBuffer(),USDG.toBuffer()]),pps=pda([b('prop_amm_pair'),offer.toBuffer()]);
 const vault=PublicKey.findProgramAddressSync([rva.toBuffer(),tp.toBuffer(),USDG.toBuffer()],ATA)[0];
 const [ro,pp,st]=await c.getMultipleAccountsInfo([roff,pps,state]);
 const rd=ro.data; const u128=(o)=>rd.readBigUInt64LE(o)+(rd.readBigUInt64LE(o+8)<<64n);
 console.log('RedemptionOffer: executed',Number(u128(104))/1e9,'ONyc  pending(requested)',Number(u128(120))/1e9,'ONyc  fee_bps',rd.readUInt16LE(136),'vault_target_bps',rd.readUInt16LE(147),'disabled',rd[149],'propAmmSellFee_bps',rd.readUInt16LE(150));
 const p=pp.data;
 console.log('PropAmmPair: enabled',p[104],'peg_haircut_bps',p.readUInt16LE(105),'exp_scaled',p.readUInt32LE(107),'cadence_thr',p.readUInt32LE(111),'wave',p.readUInt32LE(115),'epoch_s',Number(p.readBigInt64LE(119)),'wall_sens',p.readUInt32LE(127),'min_sell_haircut_onyc',Number(p.readBigUInt64LE(131))/1e9,
  'curr_sell$',Number(p.readBigUInt64LE(139))/1e6,'curr_buy$',Number(p.readBigUInt64LE(147))/1e6,'prev_net_sell$',Number(p.readBigUInt64LE(155))/1e6,'trades',p.readUInt32LE(163),'epoch_start',new Date(Number(p.readBigInt64LE(167))*1000).toISOString());
 console.log('vault USDG',(await c.getTokenAccountBalance(vault)).value.uiAmountString);
 const payer=new PublicKey('24LjDBukaUSHgPowcF2wY1XscnhChcBUDETN2UhBZMMT');
 async function quote(amt){ // amt in whole ONyc (number)
  const data=Buffer.alloc(16);Buffer.from([198,1,48,226,172,136,51,251]).copy(data);data.writeBigUInt64LE(BigInt(Math.round(amt*1e9)),8);
  const keys=[offer,pps,roff,state,rva,vault,ONYC,USDG,tp,ms].map(k=>({pubkey:k,isSigner:false,isWritable:false}));
  const {blockhash}=await c.getLatestBlockhash();
  const r=(await c.simulateTransaction(new VersionedTransaction(new TransactionMessage({payerKey:payer,recentBlockhash:blockhash,instructions:[new TransactionInstruction({programId:PROG,keys,data})]}).compileToV0Message()),{sigVerify:false,replaceRecentBlockhash:true})).value;
  if(r.err) return {err:(r.logs.find(l=>l.includes('Error Code'))||JSON.stringify(r.err)).replace(/.*Error Code: /,'')};
  const bb=Buffer.from(r.returnData.data[0],'base64');
  return {inn:Number(bb.readBigUInt64LE(96))/1e9,out:Number(bb.readBigUInt64LE(120))/1e6,nav:Number(bb.readBigUInt64LE(136))/1e9};
 }
 console.log('\nsize(ONyc)  navValue$   out$      loss_vs_NAV');
 for(const a of [100,10000,100000,250000,500000,1000000,2000000,3000000,3300000,3500000,3600000,3700000,4000000]){
   const q=await quote(a); await sleep(700);
   if(q.err) console.log(a,'ERR',q.err); else console.log(String(a).padEnd(10),(a*q.nav).toFixed(0).padStart(10),q.out.toFixed(0).padStart(10),(100*(1-q.out/(a*q.nav))).toFixed(2)+'%');
 }
})().catch(e=>console.error('ERR',e.message));
