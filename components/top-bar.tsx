import Link from "next/link";
import { brand } from "@/lib/brand";

/** Salwan Blue bar: SPS logo (blue-background version) + school name lock-up. */
export default function TopBar({ subtitle, href, children }: {
  subtitle: string; href?: string; children?: React.ReactNode;
}) {
  const inner = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={brand.logos.onBlue} alt="Salwan Public School" />
      <span className="lockup">{brand.lockupName}<small>{subtitle}</small></span>
    </>
  );
  return (
    <header className="topbar">
      {href ? <Link href={href} className="brand">{inner}</Link> : <span className="brand">{inner}</span>}
      {children}
    </header>
  );
}
