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

// Единый источник навигации: sidebar и command palette читают отсюда.
export const navItems: NavItem[] = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { title: "Metrics", href: "/metrics", icon: Table2 },
  { title: "Connections", href: "/connections", icon: Plug },
  { title: "Settings", href: "/settings", icon: Settings },
];

// Активна ли ссылка для текущего pathname (точное совпадение или вложенный сегмент).
export function isNavItemActive(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
