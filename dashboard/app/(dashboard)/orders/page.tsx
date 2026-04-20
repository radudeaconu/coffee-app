"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { Order } from "@/lib/types";
import OrderStatusBadge from "@/components/order-status-badge";
import PaymentStatusBadge from "@/components/payment-status-badge";
import OrderDetailModal from "@/components/order-detail-modal";

const STATUSES = [
  { key: "all", label: "Toate" },
  { key: "awaiting_payment", label: "Asteapta plata" },
  { key: "pending", label: "In asteptare" },
  { key: "preparing", label: "In preparare" },
  { key: "ready", label: "Gata" },
  { key: "completed", label: "Finalizate" },
  { key: "cancelled", label: "Anulate" },
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<Order | null>(null);

  const fetchOrders = useCallback(async () => {
    try {
      const params: Record<string, string> = {};
      if (filter !== "all") params.status = filter;
      const { data } = await api.get("/orders/", { params });
      setOrders(data);
    } catch { /* ignore */ } finally { setLoading(false); }
  }, [filter]);

  useEffect(() => { setLoading(true); fetchOrders(); }, [fetchOrders]);
  useEffect(() => {
    const interval = setInterval(fetchOrders, 30000);
    return () => clearInterval(interval);
  }, [fetchOrders]);

  function handleStatusChange(orderId: string, newStatus: string) {
    setOrders((prev) => prev.map((o) => o.id === orderId ? { ...o, status: newStatus as Order["status"] } : o));
    if (selected?.id === orderId) setSelected((prev) => prev ? { ...prev, status: newStatus as Order["status"] } : null);
  }

  async function quickStatusUpdate(orderId: string, newStatus: string) {
    try { await api.patch(`/orders/${orderId}/status`, { status: newStatus }); handleStatusChange(orderId, newStatus); } catch { /* ignore */ }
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

  const nextAction: Record<string, { label: string; next: string }> = {
    pending: { label: "Prepara", next: "preparing" },
    preparing: { label: "Gata", next: "ready" },
    ready: { label: "Finalizeaza", next: "completed" },
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-coffee-900">Comenzi</h1>
          <p className="mt-1 text-sm text-coffee-400">Gestioneaza comenzile clientilor</p>
        </div>
        <button
          onClick={() => { setLoading(true); fetchOrders(); }}
          className="cursor-pointer rounded-xl border border-coffee-200 bg-white px-4 py-2 text-sm font-medium text-coffee-600 hover:bg-coffee-50 transition-colors"
        >
          Reincarca
        </button>
      </div>

      <div className="mt-4 flex gap-2 flex-wrap">
        {STATUSES.map((s) => (
          <button
            key={s.key}
            onClick={() => setFilter(s.key)}
            className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-sm font-medium transition-colors duration-200 ${
              filter === s.key
                ? "bg-coffee-600 text-white shadow-sm"
                : "bg-white text-coffee-500 border border-coffee-200 hover:bg-coffee-50"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-12 flex justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-coffee-600 border-t-transparent" />
        </div>
      ) : orders.length === 0 ? (
        <p className="mt-12 text-center text-sm text-coffee-300">Nicio comanda gasita</p>
      ) : (
        <div className="mt-6 overflow-hidden rounded-2xl border border-coffee-200 bg-white shadow-sm">
          <table className="w-full">
            <thead>
              <tr className="border-b border-coffee-100 bg-coffee-50/50 text-left text-xs font-semibold uppercase tracking-wider text-coffee-400">
                <th className="px-6 py-3">Comanda</th>
                <th className="px-6 py-3">Produse</th>
                <th className="px-6 py-3">Total</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Plata</th>
                <th className="px-6 py-3">Timp</th>
                <th className="px-6 py-3">Actiune</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-coffee-50">
              {orders.map((order) => (
                <tr key={order.id} className="cursor-pointer hover:bg-coffee-50/50 transition-colors" onClick={() => setSelected(order)}>
                  <td className="px-6 py-3 text-sm font-medium text-coffee-900">#{order.id.slice(0, 8)}</td>
                  <td className="px-6 py-3 text-sm text-coffee-500">
                    {order.items.length} {order.items.length === 1 ? "produs" : "produse"}
                  </td>
                  <td className="px-6 py-3 text-sm font-semibold text-coffee-900">{Number(order.total_amount).toFixed(2)} lei</td>
                  <td className="px-6 py-3"><OrderStatusBadge status={order.status} /></td>
                  <td className="px-6 py-3"><PaymentStatusBadge status={order.payment_status} /></td>
                  <td className="px-6 py-3 text-sm text-coffee-400">{timeAgo(order.created_at)}</td>
                  <td className="px-6 py-3">
                    {nextAction[order.status] && (
                      <button
                        onClick={(e) => { e.stopPropagation(); quickStatusUpdate(order.id, nextAction[order.status].next); }}
                        className="cursor-pointer rounded-lg bg-coffee-600 px-3 py-1 text-xs font-medium text-white hover:bg-coffee-700 transition-colors"
                      >
                        {nextAction[order.status].label}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && <OrderDetailModal order={selected} onClose={() => setSelected(null)} onStatusChange={handleStatusChange} />}
    </div>
  );
}
