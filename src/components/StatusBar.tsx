import { CONFIG } from "@/config/jiguck";
import { ago } from "@/lib/format";
import type { Snapshot } from "@/lib/snapshot";

export function StatusBar({ snapshot, stale, now }: { snapshot: Snapshot; stale: boolean; now: Date }) {
  const failed = snapshot.sources.filter((s) => !s.ok);
  return (
    <section className="status" aria-label="Data status">
      <p>
        Data collected <strong>{ago(snapshot.generatedAt, now)}</strong>
        <span className="muted"> · refreshed hourly, never quoted live per visitor</span>
      </p>
      {stale && (
        <p className="alert alert-warn" role="status">
          This data is older than {CONFIG.maxCheckAgeMs / 3_600_000} hours, so labels are shown as UNKNOWN until it is refreshed.
        </p>
      )}
      {failed.length > 0 && (
        <p className="alert alert-warn" role="status">
          Some sources failed on the last collection: {failed.map((s) => s.name).join(", ")}. Anything that depends on them is shown as not
          checked or UNKNOWN.
          <span className="muted small"> ({failed.map((s) => `${s.name}: ${(s.error ?? "error").replace(/https?:\/\/\S+/g, "(request)").slice(0, 120)}`).join(" · ")})</span>
        </p>
      )}
    </section>
  );
}
