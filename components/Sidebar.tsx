"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Sidebar.module.css";

const NAV = [
  { href: "/customers", label: "Customers" },
  { href: "/invoices", label: "Invoices" },
  { href: "/tickets", label: "Tickets" },
  { href: "/audit", label: "Audit log" },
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
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? `${styles.link} ${styles.active}` : styles.link}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className={styles.footer}>Internal tool · v1</div>
    </aside>
  );
}
