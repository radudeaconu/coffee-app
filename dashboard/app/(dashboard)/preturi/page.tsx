"use client";

import StatCard from "@/components/stat-card";

const PROMOS = [
  { name: "Cold Brew -15%", products: "Toate bauturile reci", trigger: "14:00-16:00 volum scazut", timeLeft: "1h 23m", status: "activ" as const },
  { name: "Latte + Croissant Combo", products: "Latte, Croissant", trigger: "Weekend dimineata", timeLeft: "Programat", status: "programat" as const },
  { name: "Smoothie 2=1", products: "Toate smoothie-urile", trigger: "Temperatura >30C", timeLeft: "Standby", status: "standby" as const },
  { name: "Espresso -10%", products: "Espresso, Doppio", trigger: "Luni-Joi 10:00-11:00", timeLeft: "Programat", status: "programat" as const },
];

const ELASTICITY = [
  { product: "Espresso", normalPrice: "8.00", currentPrice: "8.00", elasticity: 0.8, impact: "+0%", elastic: false },
  { product: "Latte", normalPrice: "14.00", currentPrice: "14.00", elasticity: 0.9, impact: "+0%", elastic: false },
  { product: "Cold Brew", normalPrice: "16.00", currentPrice: "13.60", elasticity: 1.3, impact: "+34%", elastic: true },
  { product: "Croissant", normalPrice: "12.00", currentPrice: "12.00", elasticity: 1.2, impact: "+0%", elastic: true },
  { product: "Smoothie Mango", normalPrice: "18.00", currentPrice: "18.00", elasticity: 0.6, impact: "+0%", elastic: false },
];

const DECISIONS = [
  { time: "14:02", action: "Happy Hour activat: -15% bauturi reci", result: "Volum +34% in prima ora" },
  { time: "09:45", action: "Oferta Latte + Croissant dezactivata", result: "Volum croissante a revenit la normal" },
  { time: "08:00", action: "Pret Espresso mentinut", result: "Elasticitate sub 1.0, crestere pret ar reduce cererea" },
];

const statusStyle = {
  activ: "bg-emerald-100 text-emerald-700",
  programat: "bg-amber-100 text-amber-700",
  standby: "bg-gray-100 text-gray-500",
};

const statusLabel = { activ: "Activ", programat: "Programat", standby: "Standby" };

export default function PreturiPage() {
  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-coffee-900">Preturi Dinamice</h1>
          <p className="mt-1 text-sm text-coffee-400">Happy Hour si promotii in timp real</p>
        </div>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">Demo — Date simulate</span>
      </div>

      {/* Happy Hour card */}
      <div className="mt-6 rounded-2xl bg-gradient-to-r from-coffee-700 to-coffee-600 p-6 text-white shadow-lg">
        <div className="flex items-center gap-2 mb-3">
          <svg className="h-5 w-5 text-amber-300" fill="currentColor" viewBox="0 0 24 24"><path d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
          <span className="text-xs font-bold uppercase tracking-widest text-amber-300">Happy Hour Activ</span>
        </div>
        <h2 className="text-2xl font-bold">-15% la toate bauturile reci</h2>
        <p className="mt-1 text-coffee-200">14:00 — 16:00</p>
        <p className="mt-3 text-sm text-coffee-300">Rezultat: +34% comenzi vs. intervalul normal</p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard title="Promotii Active" value="1" color="green" icon="M13 10V3L4 14h7v7l9-11h-7z" />
        <StatCard title="Impact Vanzari" value="+34%" subtitle="In intervalul curent" color="coffee" icon="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
        <StatCard title="Evaluare Urmatoare" value="15 min" subtitle="Rulare automata" color="blue" icon="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </div>

      {/* Active promotions */}
      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900 mb-4">Promotii</h2>
        <div className="space-y-3">
          {PROMOS.map((p) => (
            <div key={p.name} className="flex items-center justify-between rounded-xl bg-coffee-50 p-4">
              <div>
                <p className="text-sm font-semibold text-coffee-900">{p.name}</p>
                <p className="text-xs text-coffee-400 mt-0.5">{p.products} · Trigger: {p.trigger}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-coffee-500">{p.timeLeft}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle[p.status]}`}>
                  {statusLabel[p.status]}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Price elasticity */}
      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900 mb-4">Elasticitate Pret</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-coffee-100 text-left text-xs font-semibold uppercase tracking-wider text-coffee-400">
                <th className="pb-3 pr-4">Produs</th>
                <th className="pb-3 pr-4 text-right">Pret Normal</th>
                <th className="pb-3 pr-4 text-right">Pret Curent</th>
                <th className="pb-3 pr-4 text-center">Elasticitate</th>
                <th className="pb-3 text-right">Impact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-coffee-50">
              {ELASTICITY.map((item) => (
                <tr key={item.product} className="hover:bg-coffee-50/50 transition-colors">
                  <td className="py-3 pr-4 text-sm font-medium text-coffee-900">{item.product}</td>
                  <td className="py-3 pr-4 text-right text-sm text-coffee-500">{item.normalPrice} lei</td>
                  <td className={`py-3 pr-4 text-right text-sm font-semibold ${item.currentPrice !== item.normalPrice ? "text-emerald-600" : "text-coffee-700"}`}>{item.currentPrice} lei</td>
                  <td className="py-3 pr-4 text-center">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${item.elastic ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700"}`}>
                      {item.elasticity.toFixed(1)} — {item.elastic ? "Elastic" : "Inelastic"}
                    </span>
                  </td>
                  <td className={`py-3 text-right text-sm font-semibold ${item.impact !== "+0%" ? "text-emerald-600" : "text-coffee-400"}`}>{item.impact}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent decisions */}
      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900 mb-4">Decizii Recente</h2>
        <div className="space-y-3">
          {DECISIONS.map((d, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl bg-coffee-50 p-4">
              <span className="text-xs font-mono font-semibold text-coffee-400 mt-0.5 w-12 shrink-0">{d.time}</span>
              <div>
                <p className="text-sm font-medium text-coffee-900">{d.action}</p>
                <p className="text-xs text-coffee-400 mt-0.5">{d.result}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
