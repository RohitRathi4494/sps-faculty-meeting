import Link from "next/link";
import { brand } from "@/lib/brand";
import { requireStaff } from "@/lib/auth";
import TopBar from "@/components/top-bar";
import TaglineBand from "@/components/tagline-band";
import { signOut } from "../login/actions";

export default async function HodLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return (
    <>
      <TopBar href="/" subtitle={brand.appName}>
        <nav>
          <Link href="/">Meetings</Link>
          {user.role === "hod" && <Link href="/meetings/new">Schedule meeting</Link>}
          {user.role === "hod" && <Link href="/staff">Staff</Link>}
        </nav>
        <span className="who">{user.name}</span>
        <form action={signOut}>
          <button className="btn secondary small">Sign out</button>
        </form>
      </TopBar>
      <main className="container">{children}</main>
      <TaglineBand />
    </>
  );
}
