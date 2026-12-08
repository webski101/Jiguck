import Link from "next/link";
import { CONFIG } from "@/config/jiguck";
import { lossRange, usd } from "@/lib/format";
import type { TokenSnapshot } from "@/lib/snapshot";
import { LabelChip } from "./LabelChip";
import { TokenAvatar } from "./TokenAvatar";

const SIZES = [100_000, 1_000_000, 5_000_000];

function tone(loss: number | null): string {
  if (loss === null) return "l-none";
  return loss <= CONFIG.greenMaxLoss ? "l-good" : loss <= CONFIG.yellowMaxLoss ? "l-warn" : "l-bad";
}

/** Dense view of the same assessed tokens as the cards. Same data, same labels, one row per token. */
export function TokenTable({ tokens }: { tokens: TokenSnapshot[] }) {
  return (
    <div className="table-card scroll-x tbl">
      <table className="reserve-table dense">
        <caption className="sr-only">Collateral tokens with their label, stress amount and market loss at three sale sizes</caption>
        <thead>
          <tr>
            <th scope="col">Token</th>
            <th scope="col">Label</th>
            <th scope="col">On Kamino</th>
            <th scope="col">Stress amount</th>
            {SIZES.map((s) => (
              <th key={s} scope="col">Market loss at {usd(s, 0)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tokens.map((t) => (
            <tr key={t.mint} data-label={t.assessment!.label}>
              <th scope="row">
                <Link href={`/token/${t.mint}`} className="tok">
                  <TokenAvatar symbol={t.symbol} size="sm" />
                  {t.symbol}
                </Link>
              </th>
              <td className="lbl"><LabelChip label={t.assessment!.label} small /></td>
              <td>{usd(t.suppliedUsd)}</td>
              <td>{t.stressUsd === null ? "n/a" : `${t.stressIsUpperBound ? "up to " : ""}${usd(t.stressUsd)}`}</td>
              {SIZES.map((s) => {
                const p = t.exits.market.curve.find((c) => c.sizeUsd === s);
                const max = p?.lossMax ?? null;
                return (
                  <td key={s} className={tone(max)}>
                    {!p ? "n/a" : max === null ? "no route" : lossRange(p.lossMin, p.lossMax)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
