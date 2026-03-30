"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { Order } from "@/lib/types";
import StatCard from "@/components/stat-card";
import OrderStatusBadge from "@/components/order-status-badge";

interface RevenueData {
  total_revenue: number;
}

interface VolumeData {
  total_orders: number;
  active_orders: number;
}

interface PopularItem {
  product_name: string;
  category: string;
  total_quantity: number;
  total_revenue: number;
}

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
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-amber-800 border-t-transparent" />
      </div>
    );
  }

  function timeAgo(iso: string) {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
      <p className="mt-1 text-sm text-gray-500">Overview of your coffee shop</p>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Revenue"
          value={`$${(revenue?.total_revenue ?? 0).toFixed(2)}`}
          color="amber"
        />
        <StatCard
          title="Total Orders"
          value={String(volume?.total_orders ?? 0)}
          color="blue"
        />
        <StatCard
          title="Active Orders"
          value={String(volume?.active_orders ?? 0)}
          subtitle="Pending + Preparing"
          color="green"
        />
        <StatCard
          title="Top Product"
          value={popular[0]?.product_name ?? "—"}
          subtitle={popular[0] ? `${popular[0].total_quantity} sold` : undefined}
          color="gray"
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Orders */}
        <div className="rounded-xl border border-gray-200 bg-white">
          <div className="border-b border-gray-200 px-6 py-4">
            <h2 className="text-lg font-semibold text-gray-900">Recent Orders</h2>
          </div>
          <div className="divide-y divide-gray-100">
            {recentOrders.length === 0 && (
              <p className="px-6 py-8 text-center text-sm text-gray-400">
                No orders yet
              </p>
            )}
            {recentOrders.map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between px-6 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    #{order.id.slice(0, 8)}
                  </p>
                  <p className="text-xs text-gray-500">
                    {order.items.length} item{order.items.length !== 1 ? "s" : ""} · {timeAgo(order.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-gray-900">
                    ${Number(order.total_amount).toFixed(2)}
                  </span>
                  <OrderStatusBadge status={order.status} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Popular Items */}
        <div className="rounded-xl border border-gray-200 bg-white">
          <div className="border-b border-gray-200 px-6 py-4">
            <h2 className="text-lg font-semibold text-gray-900">Popular Items</h2>
          </div>
          <div className="divide-y divide-gray-100">
            {popular.length === 0 && (
              <p className="px-6 py-8 text-center text-sm text-gray-400">
                No data yet
              </p>
            )}
            {popular.map((item, i) => (
              <div
                key={i}
                className="flex items-center justify-between px-6 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {item.product_name}
                  </p>
                  <p className="text-xs text-gray-500 capitalize">
                    {item.category}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-gray-900">
                    {item.total_quantity} sold
                  </p>
                  <p className="text-xs text-gray-500">
                    ${item.total_revenue.toFixed(2)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
