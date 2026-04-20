import { PaymentStatus } from "@/lib/types";

const config: Record<PaymentStatus, { label: string; classes: string }> = {
  paid: { label: "Platit", classes: "bg-emerald-100 text-emerald-800" },
  pending: { label: "Plata in asteptare", classes: "bg-amber-100 text-amber-800" },
  failed: { label: "Plata esuata", classes: "bg-red-100 text-red-800" },
  refunded: { label: "Rambursat", classes: "bg-purple-100 text-purple-800" },
};

export default function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const c = config[status] ?? { label: status, classes: "bg-gray-100 text-gray-600" };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.classes}`}>
      {c.label}
    </span>
  );
}
