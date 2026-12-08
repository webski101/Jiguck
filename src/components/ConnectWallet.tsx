"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface InjectedProvider {
  connect: () => Promise<{ publicKey?: { toString(): string } } | void>;
  publicKey?: { toString(): string } | null;
}

function findProvider(): InjectedProvider | null {
  const w = window as unknown as { phantom?: { solana?: InjectedProvider }; solana?: InjectedProvider };
  return w.phantom?.solana ?? w.solana ?? null;
}

/**
 * Reads the public address from a browser wallet and nothing else. It asks the wallet to connect,
 * takes the address, and opens the page for it. It never asks the wallet to sign anything.
 */
export function ConnectWallet() {
  const router = useRouter();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setAvailable(findProvider() !== null), []);

  async function connect() {
    setError(null);
    const p = findProvider();
    if (!p) return setAvailable(false);
    try {
      const res = await p.connect();
      const key = (res && "publicKey" in res ? res.publicKey : null) ?? p.publicKey;
      if (!key) throw new Error("The wallet did not share an address.");
      router.push(`/wallet?address=${encodeURIComponent(key.toString())}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect.");
    }
  }

  if (available === false) {
    return <p className="muted small">No browser wallet found. Paste an address instead.</p>;
  }
  return (
    <div className="connect">
      <button type="button" className="btn btn-ghost" onClick={connect} disabled={available === null}>
        Connect wallet (read-only)
      </button>
      <p className="muted tiny">Only your public address is read. Nothing is signed or sent.</p>
      {error && <p className="alert alert-warn" role="alert">{error}</p>}
    </div>
  );
}
