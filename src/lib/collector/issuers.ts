import type { CheckStatus } from "@/lib/engine/types";
import { ONRE_DOCS } from "@/lib/sources/onre";

/**
 * What we know about each token's issuer exits. This is data, not logic.
 *
 * Statuses follow the engine's meaning:
 *  - not_checked:  nobody has looked yet (keeps the label UNKNOWN)
 *  - unquantified: the exit is described by the issuer or third parties, but its
 *                  limits or delay cannot be read from a machine-checkable source
 * Only OnRe's instant sell is measured (see sources/onre.ts).
 * Notes say where each claim comes from; none is presented as measured.
 */

export interface IssuerExit {
  status: Extract<CheckStatus, "not_checked" | "unquantified" | "not_applicable">;
  note: string;
}

export interface IssuerEntry {
  name: string;
  instant: IssuerExit;
  queued: IssuerExit;
  links: { label: string; url: string }[];
  /** True when the instant exit is measured on-chain by this app. */
  measuredInstant?: "onre" | "marinade";
}

const NOT_LOOKED_AT: IssuerExit = {
  status: "not_checked",
  note: "This exit has not been looked at yet.",
};

const UNSTAKE_NOT_LOOKED_AT: IssuerEntry = {
  name: "Liquid staking token",
  instant: { status: "not_checked", note: "Instant unstake routes have not been checked yet." },
  queued: { status: "not_checked", note: "Stake-account withdrawal (about one epoch) has not been checked yet." },
  links: [],
};

export const ISSUERS: Record<string, IssuerEntry> = {
  // ONyc: OnRe
  "5Y8NV33Vv7WbnLfq3zBcKSdYPrk7g2KoiQoe7M2tcxp5": {
    name: "OnRe",
    measuredInstant: "onre",
    instant: { status: "not_checked", note: "Measured from the program's own sell quote." },
    queued: {
      status: "unquantified",
      note: "Request-based redemption (create_redemption_request, then fulfilled by OnRe). OnRe's docs state no delay, per-epoch cap or queue limit. Docs say about 15% of capital is reserved for redemptions.",
    },
    links: [
      { label: "OnRe: redemptions and onchain liquidity", url: ONRE_DOCS },
      { label: "OnRe Solana integration", url: "https://docs.onre.finance/technical-resources/onre-smart-contract-integration/solana" },
    ],
  },

  // MSOL: Marinade
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: {
    name: "Marinade",
    measuredInstant: "marinade",
    instant: { status: "not_checked", note: "Measured from the SOL held by Marinade's instant-unstake pool." },
    queued: {
      status: "unquantified",
      note: "Per Marinade's program source, a delayed unstake creates a ticket that can be claimed once the epoch ends. Limits and timing are not read from a machine-checkable source here.",
    },
    links: [{ label: "Marinade program source (liquid unstake pool)", url: "https://github.com/marinade-finance/liquid-staking-program" }],
  },

  // AUTO and PRIME: Hastra
  GNE6oDS6jHrfaV3GQVVCCp37fDnT7PiPuewMKBj2bqNm: hastra("AUTO"),
  "3b8X44fLF9ooXaUm3hhSgjpmVs6rZZ3pPoGnGahc3Uu7": hastra("PRIME"),

  // syrupUSDC: Maple
  AvZZF1YaZDziPY2RCK4oJrRVrbN3mTD9NL24hPeaZeUj: {
    name: "Maple",
    instant: { status: "not_checked", note: "Maple's instant-liquidity pools are described for Ethereum; no Solana route has been checked." },
    queued: {
      status: "unquantified",
      note: "Maple documents a first-in first-out withdrawal queue. Reported timing varies by source, and Solana-specific queue limits were not found.",
    },
    links: [{ label: "Maple FAQ", url: "https://docs.maple.finance/syrupusdc-usdt-usdg-for-lenders/faq" }],
  },

  // PST: Huma
  "59obFNBzyTBGowrkif5uK7ojS58vsuWz3ZCvg6tfZAGw": {
    name: "Huma",
    instant: NOT_LOOKED_AT_INSTANT(),
    queued: {
      status: "unquantified",
      note: "Third-party trackers describe daily redemptions backed by a liquid buffer. Huma's own documentation was not found, so limits are not confirmed.",
    },
    links: [{ label: "rwa.xyz: PST", url: "https://app.rwa.xyz/assets/PST" }],
  },

  // nOPAL: Nest
  GArhnnDj3GYhmQeApKVXaRv4TQFwhPcs3SNF6FXsTeXq: {
    name: "Nest",
    instant: NOT_LOOKED_AT_INSTANT(),
    queued: { status: "not_checked", note: "Redemption mechanics on Solana were not found." },
    links: [{ label: "rwa.xyz: nOPAL", url: "https://app.rwa.xyz/assets/nOPAL" }],
  },
};

function hastra(symbol: string): IssuerEntry {
  return {
    name: "Hastra",
    instant: {
      status: "unquantified",
      note: `Per Hastra's public program repository, ${symbol} redeems on-chain into wYLDS at a Chainlink-verified price. wYLDS is not cash, and CoinGecko showed no trading volume for it on 8 Dec, so this does not by itself produce USDC.`,
    },
    queued: {
      status: "unquantified",
      note: "Converting wYLDS to USDC is described as a request completed off-chain. Limits and delay are not published in a machine-readable form.",
    },
    links: [{ label: "Hastra vault program (README)", url: "https://github.com/provenance-io/hastra-sol-vault" }],
  };
}

function NOT_LOOKED_AT_INSTANT(): IssuerExit {
  return { ...NOT_LOOKED_AT };
}

export function issuerFor(mint: string): IssuerEntry {
  return (
    ISSUERS[mint] ?? {
      name: "Issuer not looked at",
      instant: { ...NOT_LOOKED_AT },
      queued: { ...NOT_LOOKED_AT },
      links: [],
    }
  );
}

export { UNSTAKE_NOT_LOOKED_AT };
