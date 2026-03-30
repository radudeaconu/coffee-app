"use client";

import { useState } from "react";

const DAYS = ["Luni", "Marti", "Miercuri", "Joi", "Vineri", "Sambata", "Duminica"];
const SLOTS = ["07-09", "09-12", "12-15", "15-18", "18-21"];

const LOCATIONS = [
  { id: "1", name: "Downtown Roastery" },
  { id: "2", name: "Mall Promenada" },
];

const BARISTAS = [
  { name: "Ana P.", color: "bg-sky-200 text-sky-800" },
  { name: "Mihai R.", color: "bg-amber-200 text-amber-800" },
  { name: "Elena D.", color: "bg-emerald-200 text-emerald-800" },
  { name: "Vlad T.", color: "bg-purple-200 text-purple-800" },
];

// Mock schedule: [dayIndex][slotIndex] = barista names
const MOCK_SCHEDULE: string[][][] = [
  [["Ana P.", "Mihai R."], ["Ana P."], ["Elena D.", "Vlad T."], ["Elena D."], ["Vlad T."]],
  [["Ana P.", "Mihai R."], ["Mihai R."], ["Elena D."], ["Elena D."], []],
  [["Ana P.", "Mihai R."], ["Ana P."], ["Elena D.", "Vlad T."], ["Vlad T."], []],
  [["Ana P.", "Mihai R."], ["Ana P.", "Mihai R."], ["Elena D."], ["Elena D., Vlad T."], ["Vlad T."]],
  [["Ana P.", "Mihai R."], ["Ana P.", "Mihai R."], ["Elena D.", "Vlad T."], ["Vlad T.", "Mihai R."], ["Ana P.", "Elena D.", "Vlad T."]],
  [["Mihai R."], ["Mihai R.", "Vlad T."], ["Vlad T."], [], []],
  [[], ["Elena D."], ["Elena D."], [], []],
];

// Heatmap: volume per slot [day][slot] 0-1
const HEATMAP: number[][] = [
  [0.8, 0.5, 0.6, 0.4, 0.3],
  [0.7, 0.4, 0.5, 0.3, 0.2],
  [0.8, 0.5, 0.6, 0.5, 0.3],
  [0.9, 0.6, 0.5, 0.4, 0.4],
  [0.9, 0.7, 0.7, 0.6, 0.9],
  [0.5, 0.6, 0.4, 0.2, 0.1],
  [0.2, 0.3, 0.3, 0.1, 0.0],
];

function baristaColor(name: string) {
  return BARISTAS.find((b) => name.startsWith(b.name.split(" ")[0]))?.color || "bg-gray-200 text-gray-700";
}

export default function TurePage() {
  const [location, setLocation] = useState(LOCATIONS[0].id);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-coffee-900">Planificare Ture</h1>
          <p className="mt-1 text-sm text-coffee-400">Program saptamanal optimizat per locatie</p>
        </div>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">Demo — Date simulate</span>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <label className="text-sm font-medium text-coffee-600">Locatie:</label>
        <select
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          className="rounded-xl border border-coffee-200 bg-white px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors"
        >
          {LOCATIONS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap gap-2">
        {BARISTAS.map((b) => (
          <span key={b.name} className={`rounded-full px-3 py-1 text-xs font-semibold ${b.color}`}>{b.name}</span>
        ))}
      </div>

      {/* Schedule grid */}
      <div className="mt-6 overflow-x-auto rounded-2xl border border-coffee-200 bg-white shadow-sm">
        <table className="w-full min-w-[800px]">
          <thead>
            <tr className="border-b border-coffee-100 bg-coffee-50/50">
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-coffee-400 w-20">Ora</th>
              {DAYS.map((d) => (
                <th key={d} className="px-2 py-3 text-center text-xs font-semibold uppercase tracking-wider text-coffee-400">{d}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-coffee-50">
            {SLOTS.map((slot, si) => (
              <tr key={slot} className="hover:bg-coffee-50/30 transition-colors">
                <td className="px-4 py-3 text-sm font-medium text-coffee-600">{slot}</td>
                {DAYS.map((_, di) => (
                  <td key={di} className="px-2 py-2 text-center">
                    <div className="flex flex-wrap justify-center gap-1">
                      {(MOCK_SCHEDULE[di]?.[si] || []).map((name, i) => (
                        <span key={i} className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${baristaColor(name)}`}>
                          {name}
                        </span>
                      ))}
                      {(!MOCK_SCHEDULE[di]?.[si] || MOCK_SCHEDULE[di][si].length === 0) && (
                        <span className="text-xs text-coffee-200">—</span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Heatmap */}
      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900 mb-4">Heatmap Volum Comenzi</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px]">
            <thead>
              <tr>
                <th className="w-20" />
                {DAYS.map((d) => (
                  <th key={d} className="px-2 py-2 text-center text-xs font-semibold text-coffee-400">{d.slice(0, 3)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SLOTS.map((slot, si) => (
                <tr key={slot}>
                  <td className="px-2 py-1 text-xs font-medium text-coffee-500">{slot}</td>
                  {DAYS.map((_, di) => {
                    const intensity = HEATMAP[di]?.[si] ?? 0;
                    return (
                      <td key={di} className="px-1 py-1">
                        <div
                          className="h-8 rounded-lg transition-all"
                          style={{ backgroundColor: `rgba(111, 78, 55, ${intensity})` }}
                          title={`${Math.round(intensity * 100)}% volum`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center justify-center gap-2 text-xs text-coffee-400">
          <span>Volum mic</span>
          <div className="flex gap-0.5">
            {[0.1, 0.3, 0.5, 0.7, 0.9].map((v) => (
              <div key={v} className="h-3 w-6 rounded" style={{ backgroundColor: `rgba(111, 78, 55, ${v})` }} />
            ))}
          </div>
          <span>Volum mare</span>
        </div>
      </div>
    </div>
  );
}
