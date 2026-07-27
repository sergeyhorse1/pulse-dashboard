import {
  LayoutDashboard,
  Table2,
  Plug,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
};

export const navItems: NavItem[] = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { title: "Metrics", href: "/metrics", icon: Table2 },
  { title: "Connections", href: "/connections", icon: Plug },
  { title: "Settings", href: "/settings", icon: Settings },
];

export function isNavItemActive(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
