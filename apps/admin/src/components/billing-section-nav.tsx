"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/workspace/billing", key: "overview" },
  { href: "/workspace/billing/subscription", key: "subscription" },
  { href: "/workspace/usage", key: "usage" },
  { href: "/workspace/billing/invoices", key: "invoices" },
  { href: "/workspace/billing/payment-methods", key: "paymentMethods" },
  { href: "/workspace/billing/settings", key: "settings" },
] as const;

/** Links between the existing billing screens; none of them changes billing logic. */
export function BillingSectionNav() {
  const { t } = useTranslation("settings");
  const pathname = usePathname();
  return (
    <nav aria-label={t("billingManagement.title")} className="flex flex-wrap gap-2">
      {LINKS.map((link) => {
        const active = pathname === link.href;
        return <Link className={cn("rounded-md border px-3 py-1.5 type-body", active ? "border-primary bg-primary/10 text-primary" : "bg-card hover:bg-accent")} href={link.href} key={link.href}>{t(`billingManagement.nav.${link.key}`)}</Link>;
      })}
    </nav>
  );
}
