"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { Order } from "@/lib/types";
import StatCard from "@/components/stat-card";
import OrderStatusBadge from "@/components/order-status-badge";

interface RevenueData { total_revenue: number }
interface VolumeData { total_orders: number; active_orders: number }
interface PopularItem { product_name: string; category: string; total_quantity: number; total_revenue: number }

export default function DashboardPage() {
  const [revenue, setRevenue] = useState<RevenueData | null>(null);
  const [volume, setVolume] = useState<VolumeData | null>(null);
  const [popular, setPopular] = useState<PopularItem[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get("/analytics/revenue"),
      api.get("/analytics/order-volume"),
      api.get("/analytics/popular-items?limit=5"),
      api.get("/orders/?limit=10"),
    ])
      .then(([rev, vol, pop, orders]) => {
        setRevenue(rev.data);
        setVolume(vol.data);
        setPopular(pop.data);
        setRecentOrders(orders.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-coffee-600 border-t-transparent" />
      </div>
    );
  }

  function timeAgo(iso: string) {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "acum";
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    return `${Math.floor(hours / 24)}z`;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-coffee-900">Panou Principal</h1>
      <p className="mt-1 text-sm text-coffee-400">Sumar activitate Coffee Chain</p>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Venit Total"
          value={`${(revenue?.total_revenue ?? 0).toFixed(2)} lei`}
          color="coffee"
          icon="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
        <StatCard
          title="Comenzi Totale"
          value={String(volume?.total_orders ?? 0)}
          color="blue"
          icon="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
        />
        <StatCard
          title="Comenzi Active"
          value={String(volume?.active_orders ?? 0)}
          subtitle="In asteptare + In preparare"
          color="green"
          icon="M13 10V3L4 14h7v7l9-11h-7z"
        />
        <StatCard
          title="Produs Popular"
          value={popular[0]?.product_name ?? "—"}
          subtitle={popular[0] ? `${popular[0].total_quantity} vandute` : undefined}
          color="amber"
          icon="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-coffee-200 bg-white shadow-sm">
          <div className="border-b border-coffee-100 px-6 py-4">
            <h2 className="text-lg font-semibold text-coffee-900">Comenzi Recente</h2>
          </div>
          <div className="divide-y divide-coffee-50">
            {recentOrders.length === 0 && (
              <p className="px-6 py-8 text-center text-sm text-coffee-300">Nicio comanda</p>
            )}
            {recentOrders.map((order) => (
              <div key={order.id} className="flex items-center justify-between px-6 py-3 hover:bg-coffee-50/50 transition-colors">
                <div>
                  <p className="text-sm font-medium text-coffee-900">#{order.id.slice(0, 8)}</p>
                  <p className="text-xs text-coffee-400">
                    {order.items.length} {order.items.length === 1 ? "produs" : "produse"} · {timeAgo(order.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-coffee-900">
                    {Number(order.total_amount).toFixed(2)} lei
                  </span>
                  <OrderStatusBadge status={order.status} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-coffee-200 bg-white shadow-sm">
          <div className="border-b border-coffee-100 px-6 py-4">
            <h2 className="text-lg font-semibold text-coffee-900">Produse Populare</h2>
          </div>
          <div className="divide-y divide-coffee-50">
            {popular.length === 0 && (
              <p className="px-6 py-8 text-center text-sm text-coffee-300">Fara date</p>
            )}
            {popular.map((item, i) => (
              <div key={i} className="flex items-center justify-between px-6 py-3 hover:bg-coffee-50/50 transition-colors">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-coffee-100 text-xs font-bold text-coffee-600">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-coffee-900">{item.product_name}</p>
                    <p className="text-xs text-coffee-400 capitalize">{item.category}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-coffee-900">{item.total_quantity} vandute</p>
                  <p className="text-xs text-coffee-400">{item.total_revenue.toFixed(2)} lei</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
