import {
  ArrowLeftRight,
  Building2,
  Gauge,
  History,
  Landmark,
  ScrollText,
  KeyRound,
  ListChecks,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  Webhook,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

// Pages are added here as each phase lands.
export const TENANT_NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: Gauge },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/budget", label: "Budget", icon: Wallet },
  { href: "/policy", label: "Policy", icon: ListChecks },
  { href: "/keys", label: "API keys", icon: KeyRound },
  { href: "/webhooks", label: "Webhooks", icon: Webhook },
  { href: "/team", label: "Team", icon: Users },
  { href: "/activity", label: "Activity", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const OPERATOR_NAV: NavItem[] = [
  { href: "/ops", label: "Operator console", icon: ShieldCheck },
  { href: "/ops/tenants", label: "Tenants", icon: Building2 },
  { href: "/ops/sponsors", label: "Sponsor accounts", icon: Landmark },
  { href: "/ops/audit", label: "Audit log", icon: ScrollText },
];

export function isActive(pathname: string, href: string): boolean {
  return href === "/" || href === "/ops" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
