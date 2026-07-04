"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";

import { navItems } from "@/lib/nav";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";

const RECENT_KEY = "pulse:recent-nav";
const RECENT_MAX = 3;

type CommandMenuContextValue = { setOpen: (open: boolean) => void };

const CommandMenuContext =
  React.createContext<CommandMenuContextValue | null>(null);

export function useCommandMenu(): CommandMenuContextValue {
  const ctx = React.useContext(CommandMenuContext);
  if (!ctx) {
    throw new Error("useCommandMenu must be used within <CommandMenu>.");
  }
  return ctx;
}

function readRecent(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // localStorage — недоверенный ввод: держим только известные href.
    return parsed
      .filter((h): h is string => typeof h === "string")
      .filter((h) => navItems.some((item) => item.href === h))
      .slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}

export function CommandMenu({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [recent, setRecent] = React.useState<string[]>([]);

  // P3(2): always-mounted overlay — транзиентный стейт (поиск) сбрасываем ровно на
  // переходе open→close, recent перечитываем на close→open. Через onOpenChange, а не
  // useEffect — иначе reopen показывает несвежий ввод и eslint ловит setState-in-effect.
  const handleOpenChange = React.useCallback((next: boolean) => {
    setOpen(next);
    if (next) {
      setRecent(readRecent());
    } else {
      setSearch("");
    }
  }, []);

  // Хоткей ⌘K / Ctrl+K. open в deps → замыкание видит актуальное значение (без ref).
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        handleOpenChange(!open);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, handleOpenChange]);

  const pushRecent = React.useCallback((href: string) => {
    if (typeof window === "undefined") return;
    const next = [href, ...readRecent().filter((h) => h !== href)].slice(
      0,
      RECENT_MAX,
    );
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // приватный режим/квота — recent не критичен, молча игнорируем
    }
  }, []);

  const runCommand = React.useCallback(
    (action: () => void) => {
      handleOpenChange(false);
      action();
    },
    [handleOpenChange],
  );

  const navigate = React.useCallback(
    (href: string) => {
      pushRecent(href);
      router.push(href);
    },
    [pushRecent, router],
  );

  const value = React.useMemo<CommandMenuContextValue>(
    () => ({ setOpen: handleOpenChange }),
    [handleOpenChange],
  );

  const recentItems = recent
    .map((href) => navItems.find((item) => item.href === href))
    .filter((item): item is (typeof navItems)[number] => item !== undefined);

  return (
    <CommandMenuContext.Provider value={value}>
      {children}
      <CommandDialog open={open} onOpenChange={handleOpenChange}>
        <Command>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder="Search pages and actions…"
          />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>

            {recentItems.length > 0 ? (
              <>
                <CommandGroup heading="Recent">
                  {recentItems.map((item) => (
                    <CommandItem
                      // P3(4): неймспейсим value, иначе recent-дубль делит value
                      // с основным пунктом → двойная aria-selected подсветка.
                      key={`recent:${item.href}`}
                      value={`recent:${item.href}`}
                      onSelect={() => runCommand(() => navigate(item.href))}
                    >
                      <item.icon />
                      <span>{item.title}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            ) : null}

            <CommandGroup heading="Navigation">
              {navItems.map((item) => (
                <CommandItem
                  key={item.href}
                  value={item.href}
                  onSelect={() => runCommand(() => navigate(item.href))}
                >
                  <item.icon />
                  <span>{item.title}</span>
                </CommandItem>
              ))}
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Theme">
              <CommandItem
                value="theme:light"
                onSelect={() => runCommand(() => setTheme("light"))}
              >
                <SunIcon />
                <span>Light</span>
              </CommandItem>
              <CommandItem
                value="theme:dark"
                onSelect={() => runCommand(() => setTheme("dark"))}
              >
                <MoonIcon />
                <span>Dark</span>
              </CommandItem>
              <CommandItem
                value="theme:system"
                onSelect={() => runCommand(() => setTheme("system"))}
              >
                <MonitorIcon />
                <span>System</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </CommandMenuContext.Provider>
  );
}
