import type { Metadata } from "next";
import Link from "next/link";
import { ConnectWallet } from "@/components/ConnectWallet";
import { Footer } from "@/components/Footer";
import { LabelChip } from "@/components/LabelChip";
import { Icon } from "@/components/Icon";
import { StatusBar } from "@/components/StatusBar";
import { TokenAvatar } from "@/components/TokenAvatar";
import { BACKING_EXPLANATION, COVERAGE_BANNER, EXAMPLE_WALLET, WALLET_COVERAGE_NOTE } from "@/lib/copy";
import { loadSnapshot } from "@/lib/data";
import { isSolanaAddress } from "@/lib/address";
import { pct, usd } from "@/lib/format";
import type { WalletPosition } from "@/lib/lenders/types";
import { loadWallet } from "@/lib/wallet-data";
import { indexTokens, materialCollateral, summarizeWallet, viewToken } from "@/lib/wallet";
import type { TokenIndex } from "@/lib/wallet";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "What backs my deposit | Jiguck" };

function TokenTag({ mint, symbol, index }: { mint: string; symbol: string; index: TokenIndex }) {
  const v = viewToken(mint, symbol, index);
  if (v.kind === "assessed") {
    return (
      <span className="tag">
        <TokenAvatar symbol={v.symbol} size="sm" />
        <Link href={`/token/${mint}`}>{v.symbol}</Link> <LabelChip label={v.label} small />
      </span>
    );
  }
  return (
    <span className="tag">
      <TokenAvatar symbol={symbol} size="sm" />
      {symbol}{" "}
      <span className="muted tiny">{v.kind === "reserve" ? "Liquid reserve, no label" : "Not assessed (under $10M or not covered)"}</span>
    </span>
  );
}

function Collateral({ list, index }: { list: Parameters<typeof materialCollateral>[0]; index: TokenIndex }) {
  const { shown, hidden } = materialCollateral(list);
  if (shown.length === 0) return <p className="muted small">No collateral supply was reported for this market.</p>;
  return (
    <>
      <div className="scroll-x">
        <table className="reserve-table">
          <thead>
            <tr>
              <th scope="col">Collateral</th>
              <th scope="col">Supplied</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.mint}>
                <th scope="row"><TokenTag mint={c.mint} symbol={c.symbol} index={index} /></th>
                <td>{usd(c.supplyUsd)}</td>
                <td>{pct(c.share)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hidden > 0 && <p className="muted tiny">{hidden} smaller collateral type{hidden === 1 ? "" : "s"} (under 1% each) not shown.</p>}
    </>
  );
}

function PositionCard({ p, index }: { p: WalletPosition; index: TokenIndex }) {
  const borrower = p.borrows.length > 0;
  return (
    <article className="panel position">
      <header>
        <h3 className="sym">{p.title}</h3>
        <p className="panel-sub">{p.kind === "vault" ? "Kamino vault deposit" : borrower ? "Borrowing on Kamino" : "Lending on Kamino"}</p>
      </header>

      <dl className="facts">
        <dt>{p.kind === "vault" ? "Value of your shares" : "Deposited"}</dt>
        <dd>{usd(p.depositedUsd)}</dd>
        {borrower && (
          <>
            <dt>Borrowed</dt>
            <dd>{usd(p.borrowedUsd)}</dd>
          </>
        )}
        {p.loanToValue !== undefined && p.liquidationLtv !== undefined && (
          <>
            <dt>Loan to value</dt>
            <dd>
              {pct(p.loanToValue)} <span className="muted small">of a {pct(p.liquidationLtv)} limit</span>
            </dd>
          </>
        )}
      </dl>

      {borrower && (
        <section>
          <h4>Collateral you posted</h4>
          <ul className="legs">
            {p.deposits.map((d) => (
              <li key={d.mint}>
                <TokenTag mint={d.mint} symbol={d.symbol} index={index} /> <span className="muted">{usd(d.amountUsd)}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">Borrowed: {p.borrows.map((b) => `${b.symbol} ${usd(b.amountUsd)}`).join(", ")}.</p>
        </section>
      )}

      {p.backing.map((b) => (
        <section key={b.marketId}>
          <h4>
            What backs {p.kind === "vault" ? `your vault funds in ${b.marketName}` : "your deposit"}
            {p.kind === "vault" && <span className="muted small"> ({pct(b.shareOfPosition)} of the vault)</span>}
          </h4>
          {b.marketDebtUsd !== null && <p className="muted small">{b.marketName} has {usd(b.marketDebtUsd)} borrowed in total.</p>}
          <Collateral list={b.collateral} index={index} />
        </section>
      ))}
    </article>
  );
}

export default async function WalletPage({ searchParams }: { searchParams: Promise<{ address?: string }> }) {
  const { address: raw } = await searchParams;
  const address = raw?.trim() ?? "";
  const now = new Date();

  const snap = await loadSnapshot(now);
  const valid = address !== "" && isSolanaAddress(address);
  const lookup = valid ? await loadWallet(address) : null;
  const index = snap.ok ? indexTokens(snap.snapshot.tokens, snap.snapshot.liquidReserves) : new Map();
  const summary = lookup?.ok ? summarizeWallet(lookup.result.positions, index) : null;

  return (
    <main className="wrap">
      <nav className="crumbs">
        <Link href="/"><Icon name="back" /> All collateral</Link>
      </nav>
      <header className="hero">
        <p className="eyebrow"><Icon name="wallet" /> My deposit</p>
        <h1>What <em>backs</em> my deposit</h1>
        <p className="lede">Paste a Solana address, or connect a wallet, to see what stands behind the money it has in Kamino.</p>
        <p className="muted small" role="note">{COVERAGE_BANNER} {WALLET_COVERAGE_NOTE}</p>
      </header>

      <form method="get" action="/wallet" className="wallet-form">
        <label htmlFor="address" className="muted small">Wallet address</label>
        <input id="address" name="address" defaultValue={address} placeholder="Paste a Solana address" autoComplete="off" spellCheck={false} />
        <div className="row">
          <button type="submit" className="btn btn-primary">Show what backs it</button>
          <Link className="btn btn-ghost" href={`/wallet?address=${EXAMPLE_WALLET}`}>Try an example wallet</Link>
        </div>
      </form>
      <ConnectWallet />

      {address !== "" && !valid && (
        <p className="alert alert-bad" role="alert"><Icon name="alert" /> That does not look like a Solana address. Check it and try again.</p>
      )}

      {lookup && !lookup.ok && (
        <p className="alert alert-bad" role="alert">{lookup.error} Nothing is shown rather than guessing.</p>
      )}

      {!snap.ok && lookup?.ok && (
        <p className="alert alert-warn" role="status">
          Labels are unavailable right now ({snap.error}), so tokens below are shown without them.
        </p>
      )}
      {snap.ok && lookup?.ok && <StatusBar snapshot={snap.snapshot} stale={snap.stale} now={now} />}

      {lookup?.ok && (
        <>
          {lookup.result.warnings.map((w) => (
            <p key={w} className="alert alert-warn" role="status">{w}</p>
          ))}

          {lookup.result.positions.length === 0 ? (
            <section className="panel">
              <h2>No Kamino positions found</h2>
              <p className="muted">
                This address has no open position or vault deposit in Kamino{lookup.result.hiddenDust > 0 ? ` (apart from ${lookup.result.hiddenDust} under $1)` : ""}.
                {" "}{WALLET_COVERAGE_NOTE}
              </p>
            </section>
          ) : (
            <>
              {summary && snap.ok && (
                <section className="panel">
                  <h2>Labelled tokens behind this wallet</h2>
                  {summary.assessed.length === 0 ? (
                    <p className="muted small">None of the collateral shown below is one Jiguck labels.</p>
                  ) : (
                    <ul className="legs">
                      {summary.assessed.map((a) => (
                        <li key={a.mint}>
                          <Link href={`/token/${a.mint}`}>{a.symbol}</Link> <LabelChip label={a.label} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {summary.notAssessed > 0 && (
                    <p className="muted small">{summary.notAssessed} other collateral type{summary.notAssessed === 1 ? "" : "s"} below {summary.notAssessed === 1 ? "is" : "are"} not assessed.</p>
                  )}
                  {lookup.result.positions.some((p) => p.backing.length > 0) && <p className="muted small">{BACKING_EXPLANATION}</p>}
                </section>
              )}
              <div className="grid">
                {lookup.result.positions.map((p) => (
                  <PositionCard key={p.address} p={p} index={index} />
                ))}
              </div>
              {lookup.result.hiddenDust > 0 && <p className="muted small">{lookup.result.hiddenDust} position{lookup.result.hiddenDust === 1 ? "" : "s"} under $1 not shown.</p>}
            </>
          )}
          <p className="muted tiny">Read from Kamino just now. Jiguck is read-only and never asks you to sign anything.</p>
        </>
      )}
      <Footer />
    </main>
  );
}
