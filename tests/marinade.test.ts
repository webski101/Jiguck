import { describe, expect, it } from "vitest";
import { measureMarinade } from "@/lib/collector/marinade-exit";
import { solLegAddress } from "@/lib/sources/marinade";

const SIZES = [10_000, 100_000, 1_000_000, 5_000_000];
const reader = (lamports: number[]) => {
  let i = 0;
  return async () => lamports[Math.min(i++, lamports.length - 1)];
};

describe("Marinade instant unstake", () => {
  it("derives the SOL leg address from the program source seeds", () => {
    expect(solLegAddress().toBase58()).toBe("UefNb6z6yvArqe4cJHTXCqStRsKmWhGxnZzuHbikP5Q");
  });
  it("says the stress amount cannot be taken when the pool is far smaller", async () => {
    const r = await measureMarinade(reader([105e9, 105e9]), 67, SIZES, 3.6e6, 2, 0);
    expect(r.check.status).toBe("ok");
    expect(r.check.stressLossSamples).toEqual([null, null]);
    expect(r.curve.find((c) => c.sizeUsd === 1_000_000)).toMatchObject({ noRoute: 2, lossMax: null });
    expect(r.curve.find((c) => c.sizeUsd === 1_000_000)!.samples).toBe(2);
  });
  it("leaves sizes the pool can take unmeasured instead of inventing a loss", async () => {
    const r = await measureMarinade(reader([105e9]), 67, [1_000, ...SIZES], 3.6e6, 1, 0);
    const small = r.curve.find((c) => c.sizeUsd === 1_000)!;
    expect(small).toMatchObject({ lossMin: null, lossMax: null, noRoute: 0 });
  });
  it("is unquantified, never ok, when the stress amount fits in the pool", async () => {
    const r = await measureMarinade(reader([1e14]), 67, SIZES, 3.6e6, 2, 0);
    expect(r.check.status).toBe("unquantified");
    expect(r.check.stressLossSamples).toEqual([]);
  });
  it("is unquantified without a stress amount", async () => {
    const r = await measureMarinade(reader([105e9]), 67, SIZES, null, 1, 0);
    expect(r.check.status).toBe("unquantified");
  });
  it("fails, and says so, when the pool cannot be read", async () => {
    const r = await measureMarinade(async () => { throw new Error("rpc down"); }, 67, SIZES, 3.6e6, 2, 0);
    expect(r.check.status).toBe("failed");
    expect(r.check.checkedAt).toBeNull();
    expect(r.error).toContain("rpc down");
  });
  it("fails when there is no SOL price", async () => {
    const r = await measureMarinade(reader([105e9]), null, SIZES, 3.6e6, 1, 0);
    expect(r.check.status).toBe("failed");
  });
});
