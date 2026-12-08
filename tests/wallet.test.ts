import { describe, expect, it } from "vitest";
import { parseObligation, parseVaultPosition, sfToUsd } from "@/lib/lenders/kamino-wallet";
import type { RawReserveInfo } from "@/lib/lenders/kamino-wallet";
import type { WalletPosition } from "@/lib/lenders/types";
import type { TokenSnapshot } from "@/lib/snapshot";
import { indexTokens, materialCollateral, summarizeWallet, viewToken } from "@/lib/wallet";

const ONYC = "5Y8NV33Vv7WbnLfq3zBcKSdYPrk7g2KoiQoe7M2tcxp5";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const EMPTY = "11111111111111111111111111111111";

const reserves = new Map<string, RawReserveInfo>([
  ["RONYC", { reserve: "RONYC", liquidityToken: "ONyc", liquidityTokenMint: ONYC, maxLtv: "0.75", totalSupplyUsd: "154000000", totalBorrowUsd: "0" }],
  ["RUSDC", { reserve: "RUSDC", liquidityToken: "USDC", liquidityTokenMint: USDC, maxLtv: "0", totalSupplyUsd: "90000000", totalBorrowUsd: "85000000" }],
]);

// Real values from the demo wallet's obligation: marketValueSf / 2^60
const SF_573K = "661185052161786044793150";
const SF_378K = "436258213634063697416833";

const snap = (symbol: string, mint: string, label: string | null): TokenSnapshot =>
  ({ symbol, mint, assessment: label === null ? null : { label } }) as unknown as TokenSnapshot;

describe("sfToUsd", () => {
  it("converts Kamino fixed point to dollars", () => {
    expect(sfToUsd(SF_573K)).toBeCloseTo(573486.6, 0);
    expect(sfToUsd(SF_378K)).toBeCloseTo(378393.9, 0);
  });
  it("treats missing or broken input as zero", () => {
    expect(sfToUsd(undefined)).toBe(0);
    expect(sfToUsd("not a number")).toBe(0);
  });
});

describe("parseObligation", () => {
  const raw = {
    obligationAddress: "OBL",
    state: {
      deposits: [
        { depositReserve: "RONYC", marketValueSf: SF_573K },
        { depositReserve: EMPTY, marketValueSf: "0" },
      ],
      borrows: [
        { borrowReserve: "RUSDC", marketValueSf: SF_378K },
        { borrowReserve: EMPTY, marketValueSf: "0" },
      ],
    },
    refreshedStats: { loanToValue: "0.6598", liquidationLtv: "0.75" },
  };
  it("reads a borrower: collateral deposited, USDC borrowed, LTV against the limit", () => {
    const { position, unknownReserves } = parseObligation(raw, "M", "OnRe Market", reserves);
    expect(unknownReserves).toBe(0);
    expect(position.deposits.map((d) => d.symbol)).toEqual(["ONyc"]);
    expect(position.borrows.map((d) => d.symbol)).toEqual(["USDC"]);
    expect(position.depositedUsd).toBeCloseTo(573486.6, 0);
    expect(position.loanToValue).toBeCloseTo(0.6598);
    expect(position.liquidationLtv).toBe(0.75);
  });
  it("marks deposits in reserves that have borrowers as lent out, and others not", () => {
    const lender = {
      ...raw,
      state: { deposits: [{ depositReserve: "RUSDC", marketValueSf: SF_378K }, { depositReserve: "RONYC", marketValueSf: SF_573K }], borrows: [] },
    };
    const { position } = parseObligation(lender, "M", "OnRe Market", reserves);
    expect(position.deposits.find((d) => d.symbol === "USDC")?.lentToBorrowers).toBe(true);
    expect(position.deposits.find((d) => d.symbol === "ONyc")?.lentToBorrowers).toBe(false);
    expect(position.loanToValue).toBeUndefined();
  });
  it("reports a reserve it cannot identify instead of guessing", () => {
    const odd = { ...raw, state: { ...raw.state, deposits: [{ depositReserve: "RMYSTERY", marketValueSf: SF_573K }] } };
    const { position, unknownReserves } = parseObligation(odd, "M", "OnRe Market", reserves);
    expect(unknownReserves).toBe(1);
    expect(position.deposits[0].symbol).toBe("Unknown token");
  });
});

describe("parseVaultPosition", () => {
  const alloc = {
    capitalDeployedUsd: "56464.83",
    allocations: [
      { market: "ETH", marketName: "Ethena Market", symbol: "USDG", tokenMint: "USDGMINT", suppliedUsd: "56464.67", collateral: [{ mint: "USDE", symbol: "USDe", totalSupplyUsd: "881201" }, { mint: "PYUSD", symbol: "PYUSD", totalSupplyUsd: "771575" }] },
      { market: "SOLBTC", marketName: "SOL/BTC Market", symbol: "USDG", tokenMint: "USDGMINT", suppliedUsd: "0.00001", collateral: [{ mint: "SOL", symbol: "SOL", totalSupplyUsd: "150000000" }] },
    ],
  };
  it("values shares by the vault's share price and lists where it lends", () => {
    const v = parseVaultPosition({ vaultAddress: "D1XVxx4ur7kiSgpuerUmoJXvZ3yEBFZWPx1uN7qBADFb", totalShares: "3059.117257" }, { sharePrice: "2.7195144690696673125" }, alloc)!;
    expect(v.depositedUsd).toBeCloseTo(8319.4, 0);
    expect(v.backing).toHaveLength(1); // the market holding ~0% is left out
    expect(v.backing[0].marketName).toBe("Ethena Market");
    expect(v.backing[0].shareOfPosition).toBeGreaterThan(0.99);
  });
  it("returns nothing for zero shares or a bad price", () => {
    expect(parseVaultPosition({ vaultAddress: "V", totalShares: "0" }, { sharePrice: "2" }, alloc)).toBeNull();
    expect(parseVaultPosition({ vaultAddress: "V", totalShares: "5" }, { sharePrice: "nope" }, alloc)).toBeNull();
  });
});

describe("viewToken and summarizeWallet", () => {
  const index = indexTokens(
    [snap("ONyc", ONYC, "UNKNOWN"), snap("PST", "PSTMINT", "GREEN"), snap("JitoSOL", "JITO", "YELLOW")],
    [snap("USDC", USDC, null)],
  );
  it("labels tracked tokens, shows reserves unlabelled, and never labels anything else", () => {
    expect(viewToken(ONYC, "ONyc", index)).toMatchObject({ kind: "assessed", label: "UNKNOWN" });
    expect(viewToken(USDC, "USDC", index)).toMatchObject({ kind: "reserve" });
    expect(viewToken("SMALLCAP", "SMALL", index)).toMatchObject({ kind: "not_assessed", symbol: "SMALL" });
  });

  const position = (over: Partial<WalletPosition>): WalletPosition => ({
    lenderId: "kamino", kind: "lend_obligation", address: "A", title: "T", depositedUsd: 100, borrowedUsd: 0, deposits: [], borrows: [], backing: [], ...over,
  });

  it("counts a borrower's own collateral, once", () => {
    const s = summarizeWallet([position({ borrows: [{ mint: USDC, symbol: "USDC", amountUsd: 5 }], deposits: [{ mint: ONYC, symbol: "ONyc", amountUsd: 100 }] }), position({ borrows: [{ mint: USDC, symbol: "USDC", amountUsd: 5 }], deposits: [{ mint: ONYC, symbol: "ONyc", amountUsd: 50 }] })], index);
    expect(s.assessed).toHaveLength(1);
    expect(s.counts.UNKNOWN).toBe(1);
  });
  it("does not count deposits as collateral when the wallet has no borrows", () => {
    const s = summarizeWallet([position({ deposits: [{ mint: ONYC, symbol: "ONyc", amountUsd: 100 }] })], index);
    expect(s.assessed).toHaveLength(0);
  });
  it("counts collateral behind lent funds and tallies unlabelled tokens separately", () => {
    const s = summarizeWallet(
      [position({ backing: [{ marketId: "M", marketName: "M", shareOfPosition: 1, marketDebtUsd: 1, collateral: [{ mint: "PSTMINT", symbol: "PST", supplyUsd: 60 }, { mint: "JITO", symbol: "JitoSOL", supplyUsd: 30 }, { mint: "SMALLCAP", symbol: "SMALL", supplyUsd: 10 }] }] })],
      index,
    );
    expect(s.counts).toEqual({ GREEN: 1, YELLOW: 1, RED: 0, UNKNOWN: 0 });
    expect(s.notAssessed).toBe(1);
  });
});

describe("materialCollateral", () => {
  it("hides tokens under 1% of the collateral and says how many", () => {
    const { shown, hidden } = materialCollateral([
      { mint: "A", symbol: "A", supplyUsd: 990 },
      { mint: "B", symbol: "B", supplyUsd: 9 },
      { mint: "C", symbol: "C", supplyUsd: 1 },
    ]);
    expect(shown.map((x) => x.symbol)).toEqual(["A"]);
    expect(hidden).toBe(2);
  });
  it("handles an empty list", () => {
    expect(materialCollateral([])).toEqual({ shown: [], hidden: 0 });
  });
});
