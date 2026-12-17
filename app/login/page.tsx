import { brand } from "@/lib/brand";
import TaglineBand from "@/components/tagline-band";
import LoginForm from "./login-form";

export default function LoginPage() {
  return (
    <>
      <main className="login-wrap">
        <div className="card login-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo" src={brand.logos.onLight} alt="Salwan Public School" />
          <p className="lockup">{brand.lockupName}</p>
          <h1>{brand.appName}</h1>
          <p className="muted">Sign in to schedule meetings and record minutes.</p>
          <LoginForm />
        </div>
      </main>
      <TaglineBand />
    </>
  );
}
