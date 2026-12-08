/** A monogram in a colour taken from the symbol, so every token is recognisable without fetching logos. */
export function TokenAvatar({ symbol, size = "md" }: { symbol: string; size?: "sm" | "md" | "lg" }) {
  let h = 0;
  for (const c of symbol) h = (h * 31 + c.charCodeAt(0)) % 360;
  const text = symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase();
  return (
    <span
      className={`avatar${size === "lg" ? " avatar-lg" : size === "sm" ? " avatar-sm" : ""}`}
      style={{ background: `linear-gradient(145deg, hsl(${h} 62% 46%), hsl(${(h + 38) % 360} 58% 34%))` }}
      aria-hidden="true"
    >
      {text}
    </span>
  );
}
