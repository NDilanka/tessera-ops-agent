"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Users, FileText, Ticket, ScrollText } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import styles from "./Sidebar.module.css";

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/invoices", label: "Invoices", icon: FileText },
  { href: "/tickets", label: "Tickets", icon: Ticket },
  { href: "/audit", label: "Audit log", icon: ScrollText },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>
        <span className={styles.mark}>T</span>
        <div className={styles.brandText}>
          <strong>Tessera</strong>
          <span>Support Ops</span>
        </div>
      </div>

      <nav className={styles.nav}>
        {NAV.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? `${styles.link} ${styles.active}` : styles.link}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={19} strokeWidth={1.8} className={styles.icon} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className={styles.footer}>Internal tool · v1</div>
    </aside>
  );
}
