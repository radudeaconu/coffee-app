"use client";

import { AuthProvider } from "@/lib/auth-context";
import AuthGuard from "@/components/auth-guard";
import Sidebar from "@/components/sidebar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <AuthGuard>
        <div className="flex h-screen">
          <Sidebar />
          <main className="flex-1 overflow-auto bg-coffee-50 p-8">{children}</main>
        </div>
      </AuthGuard>
    </AuthProvider>
  );
}
