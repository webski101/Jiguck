import { describe, expect, it } from "vitest";
import { CONFIG } from "@/config/jiguck";
import { assessToken, summarizeExit } from "@/lib/engine/label";
import type { CheckStatus, ExitCheck, ExitKind, TokenInput } from "@/lib/engine/types";
import { BANNED_WORDS, COVERAGE_BANNER, LABEL_DEFINITION, LABEL_TITLE } from "@/lib/copy";

const NOW = new Date("2026-12-09T12:00:00Z");
const FRESH = "2026-12-09T11:30:00Z";
const OLD = "2026-12-08T11:30:00Z"; // 24h old, past the 6h limit

function check(
  kind: ExitKind,
  status: CheckStatus,
  samples: (number | null)[] = [],
  checkedAt: string | null = FRESH,
): ExitCheck {
  return { kind, status, checkedAt, sampleCount: samples.length, stressLossSamples: samples };
}
const ok = (kind: ExitKind, samples: (number | null)[]) => check(kind, "ok", samples);
const na = (kind: ExitKind) => check(kind, "not_applicable", [], FRESH);

function input(over: Partial<TokenInput> = {}): TokenInput {
  return {
    now: NOW,
    stress: { attributedDebtUsd: 80_000_000, method: "single_collateral_market" },
    referencePrice: { status: "ok" },
    market: check("market", "not_checked", [], null),
    issuerInstant: check("issuer_instant", "not_checked", [], null),
    issuerQueued: check("issuer_queued", "not_checked", [], null),
    ...over,
  };
}

describe("stress amount", () => {
  it("is 25% of the attributed debt, from config", () => {
    expect(CONFIG.stressFraction).toBe(0.25);
    const a = assessToken(input({ market: ok("market", [0.01, 0.02]) }));
    expect(a.stressUsd).toBe(20_000_000);
  });
});

describe("GREEN", () => {
  it("market takes the stress amount at 5% or less", () => {
    const a = assessToken(input({ market: ok("market", [0.01, 0.04]) }));
    expect(a.label).toBe("GREEN");
  });
  it("5.0% exactly is still green; the worst sample decides", () => {
    expect(assessToken(input({ market: ok("market", [0.0, 0.05]) })).label).toBe("GREEN");
    expect(assessToken(input({ market: ok("market", [0.0, 0.0501]) })).label).not.toBe("GREEN");
  });
  it("an issuer instant exit can make it green when the market cannot", () => {
    const a = assessToken(
      input({
        market: ok("market", [0.4, 0.5]),
        issuerInstant: ok("issuer_instant", [0.02, 0.03]),
      }),
    );
    expect(a.label).toBe("GREEN");
    expect(a.bestInstant?.kind).toBe("issuer_instant");
  });
  it("stays green when an unrelated exit failed, because a failure cannot worsen a verified exit", () => {
    const a = assessToken(
      input({
        market: ok("market", [0.01, 0.01]),
        issuerInstant: check("issuer_instant", "failed", [], null),
        issuerQueued: check("issuer_queued", "unquantified"),
      }),
    );
    expect(a.label).toBe("GREEN");
  });
});

describe("YELLOW", () => {
  it("instant exit between 5% and 15%", () => {
    expect(assessToken(input({ market: ok("market", [0.06, 0.1]) })).label).toBe("YELLOW");
  });
  it("15.0% exactly is yellow; above it is not", () => {
    expect(assessToken(input({ market: ok("market", [0.1, 0.15]) })).label).toBe("YELLOW");
    const a = assessToken(
      input({
        market: ok("market", [0.1, 0.1501]),
        issuerInstant: na("issuer_instant"),
        issuerQueued: na("issuer_queued"),
      }),
    );
    expect(a.label).toBe("RED");
  });
  it("only a quantified queued redemption covers it", () => {
    const a = assessToken(
      input({
        market: ok("market", [null, null]),
        issuerInstant: na("issuer_instant"),
        issuerQueued: ok("issuer_queued", [0.01, 0.01]),
      }),
    );
    expect(a.label).toBe("YELLOW");
    expect(a.reasons[0].code).toBe("queued_covers");
  });
});

describe("RED needs every exit type resolved", () => {
  it("is RED when all three were checked and none covers", () => {
    const a = assessToken(
      input({
        market: ok("market", [null, null]),
        issuerInstant: na("issuer_instant"),
        issuerQueued: na("issuer_queued"),
      }),
    );
    expect(a.label).toBe("RED");
  });
  it("is RED when exits exist, were measured, and all fall outside the limits", () => {
    const a = assessToken(
      input({
        market: ok("market", [0.45, 0.83]),
        issuerInstant: ok("issuer_instant", [0.5, 0.6]),
        issuerQueued: ok("issuer_queued", [null, null]),
      }),
    );
    expect(a.label).toBe("RED");
  });
});

describe("UNKNOWN: every way data can be missing", () => {
  const failingMarket = ok("market", [0.45, 0.83]);
  const resolvedIssuer = {
    issuerInstant: na("issuer_instant"),
    issuerQueued: na("issuer_queued"),
  };

  it("market fails the test and the issuer exit was not checked (your rule)", () => {
    const a = assessToken(input({ market: failingMarket }));
    expect(a.label).toBe("UNKNOWN");
  });

  it.each<CheckStatus>(["not_checked", "failed", "stale", "unquantified"])(
    "issuer instant is %s",
    (status) => {
      const a = assessToken(
        input({
          market: failingMarket,
          issuerInstant: check("issuer_instant", status, [], null),
          issuerQueued: na("issuer_queued"),
        }),
      );
      expect(a.label).toBe("UNKNOWN");
      expect(a.reasons.some((r) => r.kind === "issuer_instant")).toBe(true);
    },
  );

  it.each<CheckStatus>(["not_checked", "failed", "stale", "unquantified"])(
    "issuer queued is %s",
    (status) => {
      const a = assessToken(
        input({
          market: failingMarket,
          issuerInstant: na("issuer_instant"),
          issuerQueued: check("issuer_queued", status, [], null),
        }),
      );
      expect(a.label).toBe("UNKNOWN");
    },
  );

  it.each<CheckStatus>(["not_checked", "failed", "stale"])("market is %s", (status) => {
    const a = assessToken(
      input({ market: check("market", status, [], null), ...resolvedIssuer }),
    );
    expect(a.label).toBe("UNKNOWN");
  });

  it("a market check older than the limit is stale, so a good old result is not GREEN", () => {
    const a = assessToken(
      input({
        market: check("market", "ok", [0.0, 0.01], OLD),
        ...resolvedIssuer,
      }),
    );
    expect(a.exits.market.status).toBe("stale");
    expect(a.label).toBe("UNKNOWN");
  });

  it("an ok check with no timestamp is treated as stale", () => {
    const a = assessToken(
      input({ market: check("market", "ok", [0, 0], null), ...resolvedIssuer }),
    );
    expect(a.label).toBe("UNKNOWN");
  });

  it("too few samples never counts as a measurement", () => {
    const a = assessToken(input({ market: ok("market", [0.01]), ...resolvedIssuer }));
    expect(a.exits.market.status).toBe("too_few_samples");
    expect(a.label).toBe("UNKNOWN");
    expect(a.reasons[0].code).toBe("too_few_samples");
  });

  it("flapping quotes (some fill, some do not) are UNKNOWN, not RED and not GREEN", () => {
    const a = assessToken(input({ market: ok("market", [0.02, null]), ...resolvedIssuer }));
    expect(a.exits.market.status).toBe("inconsistent");
    expect(a.label).toBe("UNKNOWN");
    expect(a.reasons[0].code).toBe("exit_inconsistent");
  });

  it("a queue with unpublished limits never covers: ONyc stays UNKNOWN (decision 1)", () => {
    const a = assessToken(
      input({
        market: ok("market", [0.45, 0.83]),
        issuerInstant: ok("issuer_instant", [0.5, 0.9]),
        issuerQueued: check("issuer_queued", "unquantified"),
      }),
    );
    expect(a.label).toBe("UNKNOWN");
    expect(a.exits.issuer_queued.fillsStress).toBeNull();
  });

  it("debt that cannot be attributed to the token", () => {
    const a = assessToken(
      input({
        stress: { attributedDebtUsd: null, method: "not_attributable" },
        market: ok("market", [0.0, 0.0]),
      }),
    );
    expect(a.label).toBe("UNKNOWN");
    expect(a.stressUsd).toBeNull();
    expect(a.reasons[0].code).toBe("not_attributable");
  });

  it("method not_attributable wins even if a number was supplied", () => {
    const a = assessToken(
      input({
        stress: { attributedDebtUsd: 50_000_000, method: "not_attributable" },
        market: ok("market", [0.0, 0.0]),
      }),
    );
    expect(a.label).toBe("UNKNOWN");
  });

  it("no reference price (aSOL had no CoinGecko record)", () => {
    const a = assessToken(
      input({ referencePrice: { status: "missing" }, market: ok("market", [0, 0]) }),
    );
    expect(a.label).toBe("UNKNOWN");
    expect(a.reasons[0].code).toBe("reference_price_missing");
  });

  it("conflicting reference prices (CoinGecko dSOL on 8 Dec)", () => {
    const a = assessToken(
      input({ referencePrice: { status: "conflict" }, market: ok("market", [0, 0]) }),
    );
    expect(a.label).toBe("UNKNOWN");
    expect(a.reasons[0].code).toBe("reference_price_conflict");
  });

  it("everything unchecked is UNKNOWN, never GREEN or RED", () => {
    const a = assessToken(input());
    expect(a.label).toBe("UNKNOWN");
    expect(a.reasons.length).toBe(3);
  });
});

describe("exits are never added together", () => {
  it("uses the better instant exit and reports it", () => {
    const a = assessToken(
      input({
        market: ok("market", [0.08, 0.09]),
        issuerInstant: ok("issuer_instant", [0.03, 0.04]),
      }),
    );
    expect(a.bestInstant).toEqual({ kind: "issuer_instant", maxLoss: 0.04 });
    expect(a.label).toBe("GREEN");
    expect(a.exits.market.maxLoss).toBe(0.09); // both are still reported
  });
  it("two exits that each miss the limits do not combine into a pass", () => {
    const a = assessToken(
      input({
        market: ok("market", [0.2, 0.3]),
        issuerInstant: ok("issuer_instant", [0.25, 0.35]),
        issuerQueued: na("issuer_queued"),
      }),
    );
    expect(a.label).toBe("RED");
    expect(a.bestInstant?.maxLoss).toBe(0.3);
  });
  it("bestInstant ignores exits that could not take the full amount", () => {
    const a = assessToken(
      input({
        market: ok("market", [null, null]),
        issuerInstant: ok("issuer_instant", [0.1, 0.12]),
      }),
    );
    expect(a.bestInstant?.kind).toBe("issuer_instant");
  });
});

describe("summarizeExit", () => {
  it("reports min and max across samples", () => {
    const s = summarizeExit(ok("market", [0.45, 0.83, 0.6]), NOW);
    expect(s.minLoss).toBe(0.45);
    expect(s.maxLoss).toBe(0.83);
    expect(s.fillsStress).toBe(true);
  });
  it("all samples with no route means the amount cannot be taken", () => {
    const s = summarizeExit(ok("market", [null, null]), NOW);
    expect(s.status).toBe("ok");
    expect(s.fillsStress).toBe(false);
  });
});

describe("worst-case bound (shared market, debt not attributable)", () => {
  const bound = { attributedDebtUsd: 40_000_000, method: "upper_bound" as const };

  it("stress amount is 25% of the bound and the result is marked bounded", () => {
    const a = assessToken(input({ stress: bound, market: ok("market", [0.01, 0.02]) }));
    expect(a.stressUsd).toBe(10_000_000);
    expect(a.bounded).toBe(true);
  });

  it("GREEN when even the maximum possible stress is covered, and says so", () => {
    const a = assessToken(input({ stress: bound, market: ok("market", [0.01, 0.02]) }));
    expect(a.label).toBe("GREEN");
    expect(a.reasons.map((r) => r.code)).toContain("bound_covers");
  });

  it("YELLOW at the bound, including via a queued exit that covers it", () => {
    expect(assessToken(input({ stress: bound, market: ok("market", [0.08, 0.1]) })).label).toBe("YELLOW");
    const q = assessToken(
      input({
        stress: bound,
        market: ok("market", [null, null]),
        issuerInstant: na("issuer_instant"),
        issuerQueued: ok("issuer_queued", [0.01, 0.01]),
      }),
    );
    expect(q.label).toBe("YELLOW");
    expect(q.reasons.map((r) => r.code)).toContain("bound_covers");
  });

  it("failing at the ceiling is UNKNOWN, never RED: the real debt may be smaller", () => {
    const resolved = {
      market: ok("market", [0.4, 0.5]),
      issuerInstant: na("issuer_instant"),
      issuerQueued: na("issuer_queued"),
    };
    const bounded = assessToken(input({ stress: bound, ...resolved }));
    expect(bounded.label).toBe("UNKNOWN");
    expect(bounded.reasons[0].code).toBe("bound_not_covered");
    // the same measurements against an attributed debt ARE red
    const exact = assessToken(
      input({ stress: { attributedDebtUsd: 40_000_000, method: "positions" }, ...resolved }),
    );
    expect(exact.label).toBe("RED");
    expect(exact.bounded).toBe(false);
  });

  it("all the usual UNKNOWN causes still apply under a bound", () => {
    expect(assessToken(input({ stress: bound })).label).toBe("UNKNOWN");
    expect(
      assessToken(input({ stress: bound, referencePrice: { status: "conflict" }, market: ok("market", [0, 0]) })).label,
    ).toBe("UNKNOWN");
    expect(assessToken(input({ stress: bound, market: ok("market", [0.01]) })).label).toBe("UNKNOWN"); // too few samples
  });

  it("an exact attribution is never marked bounded", () => {
    expect(assessToken(input({ market: ok("market", [0, 0]) })).bounded).toBe(false);
  });
});

describe("wording", () => {
  it("never uses banned words in labels, definitions or reasons", () => {
    const outputs: string[] = [
      ...Object.values(LABEL_TITLE),
      ...Object.values(LABEL_DEFINITION),
      COVERAGE_BANNER,
    ];
    const scenarios = [
      input(),
      input({ market: ok("market", [0.01, 0.01]) }),
      input({ market: ok("market", [0.4, 0.5]), issuerInstant: na("issuer_instant"), issuerQueued: na("issuer_queued") }),
      input({ stress: { attributedDebtUsd: null, method: "not_attributable" } }),
      input({ referencePrice: { status: "missing" } }),
      input({ referencePrice: { status: "conflict" } }),
      input({ stress: { attributedDebtUsd: 40_000_000, method: "upper_bound" }, market: ok("market", [0.01, 0.01]) }),
      input({
        stress: { attributedDebtUsd: 40_000_000, method: "upper_bound" },
        market: ok("market", [0.5, 0.6]),
        issuerInstant: na("issuer_instant"),
        issuerQueued: na("issuer_queued"),
      }),
    ];
    for (const s of scenarios) outputs.push(...assessToken(s).reasons.map((r) => r.detail));
    for (const text of outputs)
      for (const word of BANNED_WORDS) expect(text.toLowerCase()).not.toContain(word);
  });
});
