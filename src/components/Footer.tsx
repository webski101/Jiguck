import { QUOTE_NOTE } from "@/lib/copy";

export function Footer() {
  return (
    <footer className="site-foot">
      <p className="foot-row">
        Price, history and pool data provided by{" "}
        <a href="https://www.coingecko.com/en/api" rel="noopener noreferrer">CoinGecko</a>. Market quotes from Jupiter. Issuer quotes read from
        the issuer&apos;s program on Solana.
      </p>
      <p>{QUOTE_NOTE}</p>
      <p>Jiguck is read-only: it signs and sends nothing, and is not financial advice. Kamino only for now. More lenders coming.</p>
    </footer>
  );
}
