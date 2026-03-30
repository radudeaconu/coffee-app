"use client";

import StatCard from "@/components/stat-card";

const MOCK_INVENTORY = [
  { name: "Boabe Espresso", current: 4.2, max: 10, unit: "kg", daysLeft: 5, status: "ok" as const },
  { name: "Lapte Ovas", current: 5, max: 20, unit: "L", daysLeft: 2, status: "critic" as const },
  { name: "Sirop Vanilie", current: 2.1, max: 3, unit: "L", daysLeft: 8, status: "ok" as const },
  { name: "Croissante", current: 24, max: 100, unit: "buc", daysLeft: 1, status: "critic" as const },
  { name: "Lapte Integral", current: 12, max: 25, unit: "L", daysLeft: 4, status: "scazut" as const },
  { name: "Ciocolata Calda", current: 3.5, max: 5, unit: "kg", daysLeft: 7, status: "ok" as const },
  { name: "Paharele 300ml", current: 150, max: 500, unit: "buc", daysLeft: 3, status: "scazut" as const },
  { name: "Zahar Brun", current: 8, max: 10, unit: "kg", daysLeft: 12, status: "ok" as const },
];

const AUTO_ORDERS = [
  { product: "Lapte Ovas", quantity: "+15 L", urgency: "urgent" },
  { product: "Croissante", quantity: "+80 buc", urgency: "urgent" },
  { product: "Boabe Espresso", quantity: "+3 kg", urgency: "normal" },
  { product: "Paharele 300ml", quantity: "+200 buc", urgency: "normal" },
];

const statusColors = {
  ok: "text-emerald-600 bg-emerald-50",
  scazut: "text-amber-600 bg-amber-50",
  critic: "text-red-600 bg-red-50",
};

const statusLabels = { ok: "OK", scazut: "Scazut", critic: "Critic" };

const barColors = {
  ok: "bg-emerald-500",
  scazut: "bg-amber-500",
  critic: "bg-red-500",
};

export default function InventarPage() {
  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-coffee-900">Inventar Predictiv</h1>
          <p className="mt-1 text-sm text-coffee-400">Agent AI pentru gestionarea stocurilor</p>
        </div>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">Demo — Date simulate</span>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Produse" value="8" color="coffee" icon="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        <StatCard title="Stoc Critic" value="2" color="red" icon="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        <StatCard title="Comenzi Sugerate" value="4" color="amber" icon="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
        <StatCard title="Zile Pana la Critic" value="1" subtitle="Croissante" color="red" icon="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </div>

      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900 mb-4">Niveluri Stoc</h2>
        <div className="space-y-4">
          {MOCK_INVENTORY.map((item) => (
            <div key={item.name} className="flex items-center gap-4">
              <div className="w-40 shrink-0">
                <p className="text-sm font-medium text-coffee-900">{item.name}</p>
                <p className="text-xs text-coffee-400">{item.current} / {item.max} {item.unit}</p>
              </div>
              <div className="flex-1">
                <div className="h-3 rounded-full bg-coffee-100">
                  <div className={`h-3 rounded-full transition-all ${barColors[item.status]}`} style={{ width: `${Math.min((item.current / item.max) * 100, 100)}%` }} />
                </div>
              </div>
              <span className="text-xs text-coffee-400 w-16 text-right">{item.daysLeft}z ramas</span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusColors[item.status]}`}>
                {statusLabels[item.status]}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-coffee-900 mb-4">Sugestii Comanda Automata</h2>
          <div className="space-y-3">
            {AUTO_ORDERS.map((order) => (
              <div key={order.product} className="flex items-center justify-between rounded-xl bg-coffee-50 p-4">
                <div className="flex items-center gap-3">
                  <svg className="h-5 w-5 text-coffee-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
                  </svg>
                  <div>
                    <p className="text-sm font-medium text-coffee-900">{order.product}</p>
                    <p className="text-xs text-coffee-400">{order.quantity}</p>
                  </div>
                </div>
                <button className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  order.urgency === "urgent" ? "bg-red-600 text-white hover:bg-red-700" : "bg-coffee-600 text-white hover:bg-coffee-700"
                }`}>
                  Aproba
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-red-200 bg-red-50/50 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-red-800 mb-4 flex items-center gap-2">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            Alerte Critice
          </h2>
          <div className="space-y-3">
            <div className="rounded-xl bg-white border border-red-200 p-4">
              <p className="text-sm font-medium text-red-800">Lapte Ovas sub nivelul critic</p>
              <p className="text-xs text-red-600 mt-1">Stoc ramas: 5L din 20L — estimat epuizare in 2 zile</p>
            </div>
            <div className="rounded-xl bg-white border border-red-200 p-4">
              <p className="text-sm font-medium text-red-800">Croissante — stoc aproape epuizat</p>
              <p className="text-xs text-red-600 mt-1">Stoc ramas: 24 buc din 100 — estimat epuizare maine</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
