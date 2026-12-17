import { brand } from "@/lib/brand";

/**
 * Tagline in the sunray band: yellow bar, blue General Sans Semibold text,
 * three reflection hairlines above. Flat recreation of the official element —
 * swap in the standalone asset from the brand asset bank when available.
 */
export default function TaglineBand({ className = "" }: { className?: string }) {
  return (
    <div className={`tagline-band ${className}`} role="contentinfo">
      <span className="hl" />
      <span className="hl" />
      <span className="hl" />
      <div className="bar">{brand.tagline}</div>
    </div>
  );
}
