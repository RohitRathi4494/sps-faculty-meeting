import { brand } from "@/lib/brand";
import TaglineBand from "@/components/tagline-band";

export default function NotFound() {
  return (
    <>
      <main className="login-wrap">
        <div className="card login-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo" src={brand.logos.onLight} alt="Salwan Public School" />
          <p className="lockup">{brand.lockupName}</p>
          <h1>Page not found</h1>
          <p className="muted">This link may be incorrect or may have expired. Kindly contact your Head of Department.</p>
        </div>
      </main>
      <TaglineBand />
    </>
  );
}
