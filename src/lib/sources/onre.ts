/**
 * OnRe (ONyc) issuer exit, read from the program on Solana mainnet.
 *
 * READ-ONLY: this module only calls getAccountInfo / getTokenAccountBalance /
 * simulateTransaction. It never signs or sends a transaction, and holds no key.
 * Account layout and discriminators come from the program's public IDL
 * (github.com/onre-finance/onre-sol, target/idl/onreapp.json), pinned below.
 */
import {
  Connection,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { sleep } from "@/lib/http";

export const ONRE_PROGRAM = "onreuGhHHgVzMWSkj2oQDLDtvvGvoepBPkqyaubFcwe";
export const ONYC_MINT = "5Y8NV33Vv7WbnLfq3zBcKSdYPrk7g2KoiQoe7M2tcxp5";
export const USDG_MINT = "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH";
export const ONRE_DOCS = "https://docs.onre.finance/technical-resources/redemptions-and-onchain-liquidity";

const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const QUOTE_SWAP_SELL = Buffer.from([198, 1, 48, 226, 172, 136, 51, 251]);
/** Any funded address works as fee payer when signatures are not verified. Nothing is signed. */
const SIM_FEE_PAYER = new PublicKey("24LjDBukaUSHgPowcF2wY1XscnhChcBUDETN2UhBZMMT");

const PLACEHOLDER_BLOCKHASH = "11111111111111111111111111111111";
const program = new PublicKey(ONRE_PROGRAM);
const onyc = new PublicKey(ONYC_MINT);
const usdg = new PublicKey(USDG_MINT);
const pda = (seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, program)[0];
const seed = (s: string) => Buffer.from(s);

export type OnreQuote =
  | { ok: true; onycIn: number; usdgOut: number; navPrice: number; feeOnyc: number; quotedAt: string }
  | { ok: false; reason: "insufficient_balance" | "invalid_amount" | "disabled" | "error"; detail: string };

export interface OnreState {
  vaultUsdg: number;
  pendingRedemptionsOnyc: number;
  executedRedemptionsOnyc: number;
  redemptionOfferDisabled: boolean;
  propAmmEnabled: boolean;
  propAmmSellFeeBps: number;
  currentEpochSellUsd: number;
  prevNetSellUsd: number;
  epochStart: string;
}

export class OnreClient {
  private conn: Connection;
  private accts: ReturnType<OnreClient["derive"]> | null = null;

  constructor(rpcUrl: string) {
    this.conn = new Connection(rpcUrl, "confirmed");
  }

  private derive(usdgProgram: PublicKey) {
    const state = pda([seed("state")]);
    const marketStats = pda([seed("market_stats")]);
    const vaultAuth = pda([seed("redemption_offer_vault_authority")]);
    // Selling ONyc uses the reverse (stable -> ONyc) offer and its prop-AMM pair.
    const offer = pda([seed("offer"), usdg.toBuffer(), onyc.toBuffer()]);
    const redemptionOffer = pda([seed("redemption_offer"), onyc.toBuffer(), usdg.toBuffer()]);
    const propAmmPair = pda([seed("prop_amm_pair"), offer.toBuffer()]);
    const vault = PublicKey.findProgramAddressSync(
      [vaultAuth.toBuffer(), usdgProgram.toBuffer(), usdg.toBuffer()],
      ATA_PROGRAM,
    )[0];
    return { state, marketStats, vaultAuth, offer, redemptionOffer, propAmmPair, vault, usdgProgram };
  }

  private async accounts() {
    if (this.accts) return this.accts;
    const mint = await this.conn.getAccountInfo(usdg);
    if (!mint) throw new Error("USDG mint not found");
    this.accts = this.derive(mint.owner);
    return this.accts;
  }

  /** Current redemption-vault balance, pending queue and curve state. */
  async readState(): Promise<OnreState> {
    const a = await this.accounts();
    const [ro, pp, vault] = await Promise.all([
      this.conn.getAccountInfo(a.redemptionOffer),
      this.conn.getAccountInfo(a.propAmmPair),
      this.conn.getTokenAccountBalance(a.vault),
    ]);
    if (!ro || !pp) throw new Error("OnRe redemption offer or prop-AMM pair account not found");
    const r = ro.data;
    const u128 = (o: number) => r.readBigUInt64LE(o) + (r.readBigUInt64LE(o + 8) << 64n);
    const p = pp.data;
    return {
      vaultUsdg: Number(vault.value.amount) / 1e6,
      executedRedemptionsOnyc: Number(u128(104)) / 1e9,
      pendingRedemptionsOnyc: Number(u128(120)) / 1e9,
      redemptionOfferDisabled: r[149] !== 0,
      propAmmEnabled: p[104] === 1,
      propAmmSellFeeBps: r.readUInt16LE(150),
      currentEpochSellUsd: Number(p.readBigUInt64LE(139)) / 1e6,
      prevNetSellUsd: Number(p.readBigUInt64LE(155)) / 1e6,
      epochStart: new Date(Number(p.readBigInt64LE(167)) * 1000).toISOString(),
    };
  }

  /** `quote_swap_sell` by simulation. `onycAmount` is in whole ONyc. */
  async quoteSell(onycAmount: number): Promise<OnreQuote> {
    const a = await this.accounts();
    const raw = BigInt(Math.round(onycAmount * 1e9));
    if (raw <= 0n) return { ok: false, reason: "invalid_amount", detail: "amount must be positive" };
    const data = Buffer.alloc(16);
    QUOTE_SWAP_SELL.copy(data);
    data.writeBigUInt64LE(raw, 8);
    // Order is the IDL's account order for quote_swap_sell. All read-only, none signers.
    const keys = [
      a.offer, a.propAmmPair, a.redemptionOffer, a.state, a.vaultAuth, a.vault,
      onyc, usdg, a.usdgProgram, a.marketStats,
    ].map((pubkey) => ({ pubkey, isSigner: false, isWritable: false }));
    const ix = new TransactionInstruction({ programId: program, keys, data });
    try {
      // replaceRecentBlockhash makes the node substitute a real one, so a placeholder is enough
      // and saves an RPC call per quote.
      const tx = new VersionedTransaction(
        new TransactionMessage({
          payerKey: SIM_FEE_PAYER,
          recentBlockhash: PLACEHOLDER_BLOCKHASH,
          instructions: [ix],
        }).compileToV0Message(),
      );
      const sim = (await this.conn.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true })).value;
      if (sim.err) {
        const log = (sim.logs ?? []).find((l) => l.includes("Error Code")) ?? JSON.stringify(sim.err);
        if (/InsufficientBalance/.test(log)) return { ok: false, reason: "insufficient_balance", detail: log };
        if (/InvalidAmount/.test(log)) return { ok: false, reason: "invalid_amount", detail: log };
        if (/Disabled|KillSwitch/.test(log)) return { ok: false, reason: "disabled", detail: log };
        return { ok: false, reason: "error", detail: log };
      }
      if (!sim.returnData) return { ok: false, reason: "error", detail: "no return data" };
      return decodeQuote(Buffer.from(sim.returnData.data[0], "base64"));
    } catch (e) {
      return { ok: false, reason: "error", detail: e instanceof Error ? e.message : String(e) };
    }
  }

  async pause(ms = 700) {
    await sleep(ms);
  }
}

/**
 * Return data layout (152 bytes): 3 pubkeys (96), then u64s: amount in (9dp),
 * amount after fee, fee, quote out (USDG, 6dp), minimum out, NAV price (9dp), unix time.
 */
export function decodeQuote(b: Buffer): OnreQuote {
  if (b.length < 152) return { ok: false, reason: "error", detail: `unexpected return length ${b.length}` };
  const u = (o: number) => Number(b.readBigUInt64LE(o));
  return {
    ok: true,
    onycIn: u(96) / 1e9,
    feeOnyc: u(112) / 1e9,
    usdgOut: u(120) / 1e6,
    navPrice: u(136) / 1e9,
    quotedAt: new Date(u(144) * 1000).toISOString(),
  };
}
