"use client";

import { useState } from "react";
import { Order } from "@/lib/types";
import OrderStatusBadge from "./order-status-badge";
import PaymentStatusBadge from "./payment-status-badge";
import ConfirmDialog from "./confirm-dialog";
import api from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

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

export default function OrderDetailModal({ order: initialOrder, onClose, onStatusChange }: Props) {
  const { user } = useAuth();
  const [order, setOrder] = useState(initialOrder);
  const [confirmRefund, setConfirmRefund] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  async function updateStatus(newStatus: string) {
    try {
      await api.patch(`/orders/${order.id}/status`, { status: newStatus });
      setOrder((o) => ({ ...o, status: newStatus as Order["status"] }));
      onStatusChange(order.id, newStatus);
    } catch { /* ignore */ }
  }

  async function handleRefund() {
    setConfirmRefund(false);
    setRefunding(true);
    setRefundError(null);
    try {
      const { data } = await api.post(`/payments/refund/${order.id}`);
      setOrder(data);
      onStatusChange(order.id, data.status);
    } catch (e) {
      const err = e as { response?: { data?: { detail?: string } } };
      setRefundError(err?.response?.data?.detail || "Rambursarea a esuat");
    } finally {
      setRefunding(false);
    }
  }

  const total = Number(order.total_amount);
  const credit = Number(order.credit_applied);
  const paid = Number(order.amount_paid);
  const canRefund = user?.role === "owner" && order.payment_status === "paid";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-coffee-200">
        <div className="flex items-center justify-between border-b border-coffee-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-coffee-900">Comanda #{order.id.slice(0, 8)}</h2>
            <p className="text-xs text-coffee-400">{new Date(order.created_at).toLocaleString("ro-RO")}</p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.payment_status} />
          </div>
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
            <span>{total.toFixed(2)} lei</span>
          </div>
        </div>

        <div className="px-6 pb-4">
          <h3 className="mb-2 text-sm font-medium text-coffee-400">Plata</h3>
          <div className="rounded-xl border border-coffee-200 px-4 py-3 text-sm">
            <div className="flex justify-between py-1">
              <span className="text-coffee-500">Credit aplicat</span>
              <span className="font-medium text-coffee-900">-{credit.toFixed(2)} lei</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-coffee-500">Platit cu cardul</span>
              <span className="font-medium text-coffee-900">{paid.toFixed(2)} lei</span>
            </div>
            {order.payment_intent_id && (
              <div className="flex justify-between py-1">
                <span className="text-coffee-500">ID tranzactie</span>
                <span className="font-mono text-xs text-coffee-700">{order.payment_intent_id}</span>
              </div>
            )}
          </div>
          {refundError && <p className="mt-2 text-sm text-red-600">{refundError}</p>}
          {canRefund && (
            <button
              onClick={() => setConfirmRefund(true)}
              disabled={refunding}
              className="mt-3 w-full cursor-pointer rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {refunding ? "Se ramburseaza..." : "Rambursare integrala"}
            </button>
          )}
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

      {confirmRefund && (
        <ConfirmDialog
          title="Rambursare integrala"
          message={`Vei rambursa ${paid.toFixed(2)} lei prin Stripe si vei restitui ${credit.toFixed(2)} lei credit clientului. Comanda va fi anulata. Continui?`}
          confirmLabel="Ramburseaza"
          onConfirm={handleRefund}
          onCancel={() => setConfirmRefund(false)}
        />
      )}
    </div>
  );
}
