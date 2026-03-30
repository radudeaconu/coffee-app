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
    { label: "Start Preparing", next: "preparing" },
    { label: "Cancel", next: "cancelled" },
  ],
  preparing: [
    { label: "Mark Ready", next: "ready" },
    { label: "Cancel", next: "cancelled" },
  ],
  ready: [{ label: "Complete", next: "completed" }],
};

export default function OrderDetailModal({
  order,
  onClose,
  onStatusChange,
}: Props) {
  async function updateStatus(newStatus: string) {
    try {
      await api.patch(`/orders/${order.id}/status`, { status: newStatus });
      onStatusChange(order.id, newStatus);
    } catch {
      // ignore
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Order #{order.id.slice(0, 8)}
            </h2>
            <p className="text-xs text-gray-500">
              {new Date(order.created_at).toLocaleString()}
            </p>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        <div className="px-6 py-4">
          <h3 className="mb-2 text-sm font-medium text-gray-500">Items</h3>
          <div className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between px-4 py-2.5"
              >
                <div>
                  <span className="text-sm font-medium text-gray-900">
                    {item.product_name || "Item"}
                  </span>
                  <span className="ml-2 text-sm text-gray-500">
                    x{item.quantity}
                  </span>
                </div>
                <span className="text-sm font-medium text-gray-900">
                  ${(Number(item.unit_price) * item.quantity).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between text-base font-bold text-gray-900">
            <span>Total</span>
            <span>${Number(order.total_amount).toFixed(2)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-gray-200 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            Close
          </button>
          <div className="flex gap-2">
            {(statusFlow[order.status] || []).map((action) => (
              <button
                key={action.next}
                onClick={() => updateStatus(action.next)}
                className={`rounded-lg px-4 py-2 text-sm font-medium ${
                  action.next === "cancelled"
                    ? "border border-red-200 text-red-700 hover:bg-red-50"
                    : "bg-amber-800 text-white hover:bg-amber-900"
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
