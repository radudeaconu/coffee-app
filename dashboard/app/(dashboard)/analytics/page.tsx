"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import StatCard from "@/components/stat-card";

interface RevenueData { total_revenue: number }
interface VolumeData { total_orders: number; active_orders: number }
interface PopularItem { product_name: string; category: string; total_quantity: number; total_revenue: number }

export default function AnalyticsPage() {
  const [revenue, setRevenue] = useState<RevenueData | null>(null);
  const [volume, setVolume] = useState<VolumeData | null>(null);
  const [popular, setPopular] = useState<PopularItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get("/analytics/revenue"),
      api.get("/analytics/order-volume"),
      api.get("/analytics/popular-items?limit=10"),
    ])
      .then(([rev, vol, pop]) => {
        setRevenue(rev.data);
        setVolume(vol.data);
        setPopular(pop.data);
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

  const maxQty = Math.max(...popular.map((p) => p.total_quantity), 1);

  return (
    <div>
      <h1 className="text-2xl font-bold text-coffee-900">Analitice</h1>
      <p className="mt-1 text-sm text-coffee-400">Statistici si rapoarte</p>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard title="Venit Total" value={`${(revenue?.total_revenue ?? 0).toFixed(2)} lei`} color="coffee" icon="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        <StatCard title="Comenzi Totale" value={String(volume?.total_orders ?? 0)} color="blue" icon="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        <StatCard title="Comenzi Active" value={String(volume?.active_orders ?? 0)} color="green" icon="M13 10V3L4 14h7v7l9-11h-7z" />
      </div>

      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900 mb-6">Top Produse — Cantitate Vanduta</h2>
        <div className="space-y-4">
          {popular.map((item, i) => (
            <div key={i} className="flex items-center gap-4">
              <span className="w-6 text-right text-sm font-bold text-coffee-400">{i + 1}</span>
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-coffee-900">{item.product_name}</span>
                  <span className="text-sm font-semibold text-coffee-600">{item.total_quantity} buc</span>
                </div>
                <div className="h-2.5 rounded-full bg-coffee-100">
                  <div
                    className="h-2.5 rounded-full bg-coffee-500 transition-all duration-500"
                    style={{ width: `${(item.total_quantity / maxQty) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
          {popular.length === 0 && <p className="text-center text-sm text-coffee-300 py-4">Fara date</p>}
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900 mb-4">Venit per Produs</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-coffee-100 text-left text-xs font-semibold uppercase tracking-wider text-coffee-400">
                <th className="pb-3 pr-4">#</th>
                <th className="pb-3 pr-4">Produs</th>
                <th className="pb-3 pr-4">Categorie</th>
                <th className="pb-3 pr-4 text-right">Cantitate</th>
                <th className="pb-3 text-right">Venit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-coffee-50">
              {popular.map((item, i) => (
                <tr key={i} className="hover:bg-coffee-50/50 transition-colors">
                  <td className="py-2.5 pr-4 text-sm text-coffee-400">{i + 1}</td>
                  <td className="py-2.5 pr-4 text-sm font-medium text-coffee-900">{item.product_name}</td>
                  <td className="py-2.5 pr-4 text-sm text-coffee-400 capitalize">{item.category}</td>
                  <td className="py-2.5 pr-4 text-right text-sm font-semibold text-coffee-700">{item.total_quantity}</td>
                  <td className="py-2.5 text-right text-sm font-semibold text-coffee-600">{item.total_revenue.toFixed(2)} lei</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
