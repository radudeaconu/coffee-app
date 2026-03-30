"use client";

import { Order } from "@/lib/types";
import OrderStatusBadge from "./order-status-badge";
import api from "@/lib/api";

interface Props {
  order: Order;
  onClose: () => void;
  onStatusChange: (orderId: string, status: string) => void;
}

const statusFlow: Record<string, { label: string; next: string }[]> = {
  pending: [
    { label: "Incepe Prepararea", next: "preparing" },
    { label: "Anuleaza", next: "cancelled" },
  ],
  preparing: [
    { label: "Marcheaza Gata", next: "ready" },
    { label: "Anuleaza", next: "cancelled" },
  ],
  ready: [{ label: "Finalizeaza", next: "completed" }],
};

export default function OrderDetailModal({ order, onClose, onStatusChange }: Props) {
  async function updateStatus(newStatus: string) {
    try { await api.patch(`/orders/${order.id}/status`, { status: newStatus }); onStatusChange(order.id, newStatus); } catch { /* ignore */ }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-coffee-200">
        <div className="flex items-center justify-between border-b border-coffee-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-coffee-900">Comanda #{order.id.slice(0, 8)}</h2>
            <p className="text-xs text-coffee-400">{new Date(order.created_at).toLocaleString("ro-RO")}</p>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        <div className="px-6 py-4">
          <h3 className="mb-2 text-sm font-medium text-coffee-400">Produse</h3>
          <div className="divide-y divide-coffee-50 rounded-xl border border-coffee-200">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between px-4 py-2.5">
                <div>
                  <span className="text-sm font-medium text-coffee-900">{item.product_name || "Produs"}</span>
                  <span className="ml-2 text-sm text-coffee-400">x{item.quantity}</span>
                </div>
                <span className="text-sm font-medium text-coffee-900">{(Number(item.unit_price) * item.quantity).toFixed(2)} lei</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between text-base font-bold text-coffee-900">
            <span>Total</span>
            <span>{Number(order.total_amount).toFixed(2)} lei</span>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-coffee-100 px-6 py-4">
          <button onClick={onClose} className="cursor-pointer rounded-xl border border-coffee-200 px-4 py-2 text-sm font-medium text-coffee-600 hover:bg-coffee-50 transition-colors">Inchide</button>
          <div className="flex gap-2">
            {(statusFlow[order.status] || []).map((action) => (
              <button
                key={action.next}
                onClick={() => updateStatus(action.next)}
                className={`cursor-pointer rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                  action.next === "cancelled"
                    ? "border border-red-200 text-red-700 hover:bg-red-50"
                    : "bg-coffee-600 text-white hover:bg-coffee-700"
                }`}
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
