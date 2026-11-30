import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/LogoutButton";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/stylists", label: "Stylists" },
  { href: "/admin/appointments", label: "Appointments" },
  { href: "/admin/consents", label: "Consents" },
  { href: "/admin/import", label: "Import" },
  { href: "/admin/settings", label: "Settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "manager") redirect("/today");
  return (
    <div className="app-wide">
      <header className="topbar">
        <div>
          <p className="eyebrow">Salon Sora · Manager</p>
          <h1>Manager</h1>
        </div>
        <LogoutButton />
      </header>
      <nav className="nav">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href}>
            {link.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
