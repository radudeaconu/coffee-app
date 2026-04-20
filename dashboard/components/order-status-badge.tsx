const statusConfig: Record<string, { label: string; classes: string }> = {
  awaiting_payment: { label: "Asteapta plata", classes: "bg-orange-100 text-orange-800" },
  pending: { label: "In asteptare", classes: "bg-amber-100 text-amber-800" },
  preparing: { label: "In preparare", classes: "bg-sky-100 text-sky-800" },
  ready: { label: "Gata", classes: "bg-emerald-100 text-emerald-800" },
  completed: { label: "Finalizata", classes: "bg-gray-100 text-gray-600" },
  cancelled: { label: "Anulata", classes: "bg-red-100 text-red-800" },
};

export default function OrderStatusBadge({ status }: { status: string }) {
  const config = statusConfig[status] || { label: status, classes: "bg-gray-100 text-gray-600" };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${config.classes}`}>
      {config.label}
    </span>
  );
}
