"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

interface NavItem {
  href: string;
  label: string;
  icon: string;
  roles: ("staff" | "owner")[];
  section?: string;
}

const navItems: NavItem[] = [
  {
    href: "/dashboard",
    label: "Panou Principal",
    icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-4 0a1 1 0 01-1-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 01-1 1",
    roles: ["staff", "owner"],
  },
  {
    href: "/orders",
    label: "Comenzi",
    icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2",
    roles: ["staff", "owner"],
  },
  {
    href: "/menu",
    label: "Meniu",
    icon: "M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253",
    roles: ["staff", "owner"],
  },
  {
    href: "/analytics",
    label: "Analitice",
    icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
    roles: ["staff", "owner"],
  },
  // Staff-only
  {
    href: "/turele-mele",
    label: "Turele Mele",
    icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
    roles: ["staff"],
  },
  // Owner AI agents
  {
    href: "/disponibilitate-staff",
    label: "Disponibilitate Staff",
    icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01",
    roles: ["owner"],
    section: "Echipa",
  },
  {
    href: "/inventar",
    label: "Inventar Predictiv",
    icon: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4",
    roles: ["owner"],
    section: "Agenti AI",
  },
  {
    href: "/ture",
    label: "Planificare Ture",
    icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z",
    roles: ["owner"],
  },
  {
    href: "/preturi",
    label: "Preturi Dinamice",
    icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    roles: ["owner"],
  },
  // Settings for all
  {
    href: "/settings",
    label: "Setari",
    icon: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z",
    roles: ["staff", "owner"],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const role = user?.role as "staff" | "owner";

  const filtered = navItems.filter((item) => item.roles.includes(role));

  let lastSection: string | undefined;

  return (
    <aside className="flex h-screen w-64 flex-col bg-coffee-900 text-white">
      <div className="flex h-16 items-center gap-3 border-b border-coffee-700 px-6">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-coffee-600">
          <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
          </svg>
        </div>
        <span className="text-lg font-bold tracking-tight">Coffee Chain</span>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {filtered.map((item) => {
          const showSection = item.section && item.section !== lastSection;
          if (item.section) lastSection = item.section;
          const isActive = pathname === item.href;

          return (
            <div key={item.href}>
              {showSection && (
                <p className="mb-2 mt-6 px-3 text-[11px] font-semibold uppercase tracking-widest text-coffee-400">
                  {item.section}
                </p>
              )}
              <Link
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? "bg-coffee-600 text-white shadow-lg shadow-coffee-900/50"
                    : "text-coffee-300 hover:bg-coffee-800 hover:text-white"
                }`}
              >
                <svg
                  className="h-5 w-5 flex-shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                </svg>
                {item.label}
              </Link>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-coffee-700 p-4">
        <div className="mb-3 rounded-xl bg-coffee-800 px-3 py-2.5">
          <p className="text-sm font-medium text-white truncate">{user?.full_name}</p>
          <p className="text-xs text-coffee-400 truncate">{user?.email}</p>
          <span className="mt-1.5 inline-block rounded-full bg-coffee-600 px-2.5 py-0.5 text-[11px] font-semibold text-white uppercase tracking-wide">
            {user?.role}
          </span>
        </div>
        <button
          onClick={logout}
          className="w-full cursor-pointer rounded-xl border border-coffee-700 px-3 py-2 text-sm font-medium text-coffee-300 hover:bg-coffee-800 hover:text-white transition-colors duration-200"
        >
          Deconectare
        </button>
      </div>
    </aside>
  );
}
