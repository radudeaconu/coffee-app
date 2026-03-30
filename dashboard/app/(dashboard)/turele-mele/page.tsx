"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";

const DAYS = ["Luni", "Marti", "Miercuri", "Joi", "Vineri", "Sambata", "Duminica"];
const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 7:00 - 20:00

// Mock current week shifts
const MY_SHIFTS = [
  { day: 0, start: "08:00", end: "14:00", location: "Downtown Roastery" },
  { day: 1, start: "08:00", end: "14:00", location: "Downtown Roastery" },
  { day: 2, start: "14:00", end: "20:00", location: "Mall Promenada" },
  { day: 4, start: "08:00", end: "18:00", location: "Downtown Roastery" },
];

const dayColors = [
  "bg-sky-100 text-sky-800 border-sky-200",
  "bg-amber-100 text-amber-800 border-amber-200",
  "bg-emerald-100 text-emerald-800 border-emerald-200",
  "bg-purple-100 text-purple-800 border-purple-200",
  "bg-red-100 text-red-800 border-red-200",
  "bg-pink-100 text-pink-800 border-pink-200",
  "bg-indigo-100 text-indigo-800 border-indigo-200",
];

function getNextMonday(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? 1 : 8 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().split("T")[0];
}

function getCurrentMonday(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().split("T")[0];
}

export default function TureleMelePage() {
  // Availability grid: [day][hour] = available
  const [grid, setGrid] = useState<boolean[][]>(() =>
    Array.from({ length: 7 }, () => Array(14).fill(false))
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loadingAvail, setLoadingAvail] = useState(true);

  const nextMonday = getNextMonday();
  const currentMonday = getCurrentMonday();

  // Load existing availability
  useEffect(() => {
    api
      .get("/availability/", { params: { week_start_date: nextMonday } })
      .then(({ data }) => {
        if (data && data.length > 0) {
          const newGrid = Array.from({ length: 7 }, () => Array(14).fill(false));
          for (const slot of data) {
            const [sh] = slot.start_time.split(":").map(Number);
            const [eh] = slot.end_time.split(":").map(Number);
            for (let h = sh; h < eh; h++) {
              const idx = h - 7;
              if (idx >= 0 && idx < 14) newGrid[slot.day_of_week][idx] = true;
            }
          }
          setGrid(newGrid);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingAvail(false));
  }, [nextMonday]);

  function toggleCell(day: number, hour: number) {
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      next[day][hour] = !next[day][hour];
      return next;
    });
    setSaved(false);
  }

  function toggleDay(day: number) {
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      const allSelected = next[day].every(Boolean);
      next[day] = next[day].map(() => !allSelected);
      return next;
    });
    setSaved(false);
  }

  async function saveAvailability() {
    setSaving(true);
    // Convert grid to slots
    const slots: { day_of_week: number; start_time: string; end_time: string }[] = [];
    for (let d = 0; d < 7; d++) {
      let start: number | null = null;
      for (let h = 0; h <= 14; h++) {
        const available = h < 14 && grid[d][h];
        if (available && start === null) {
          start = h + 7;
        } else if (!available && start !== null) {
          slots.push({
            day_of_week: d,
            start_time: `${String(start).padStart(2, "0")}:00`,
            end_time: `${String(h + 7).padStart(2, "0")}:00`,
          });
          start = null;
        }
      }
    }

    try {
      await api.post("/availability/", { week_start_date: nextMonday, slots });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-coffee-900">Turele Mele</h1>
      <p className="mt-1 text-sm text-coffee-400">Program si disponibilitate</p>

      {/* Current week shifts */}
      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900 mb-1">Turele Mele — Saptamana Curenta</h2>
        <p className="text-xs text-coffee-400 mb-4">Saptamana {currentMonday}</p>

        {MY_SHIFTS.length === 0 ? (
          <p className="text-sm text-coffee-300 py-4 text-center">Nicio tura programata</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {MY_SHIFTS.map((shift, i) => (
              <div key={i} className={`rounded-xl border p-4 ${dayColors[shift.day]}`}>
                <p className="text-sm font-bold">{DAYS[shift.day]}</p>
                <p className="text-lg font-semibold mt-0.5">{shift.start} — {shift.end}</p>
                <p className="text-xs mt-1 opacity-70">{shift.location}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Availability grid for next week */}
      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-semibold text-coffee-900">Disponibilitate — Saptamana Viitoare</h2>
          <div className="flex items-center gap-3">
            {saved && <span className="text-sm text-emerald-600 font-medium">Salvat!</span>}
            <button
              onClick={saveAvailability}
              disabled={saving}
              className="cursor-pointer rounded-xl bg-coffee-600 px-4 py-2 text-sm font-semibold text-white hover:bg-coffee-700 disabled:opacity-50 transition-colors"
            >
              {saving ? "Se salveaza..." : "Salveaza Disponibilitatea"}
            </button>
          </div>
        </div>
        <p className="text-xs text-coffee-400 mb-4">
          Saptamana {nextMonday} — Click pe celule pentru a marca orele disponibile
        </p>

        {loadingAvail ? (
          <div className="flex justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-coffee-600 border-t-transparent" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr>
                  <th className="w-16 px-2 py-2 text-left text-xs font-semibold text-coffee-400">Ora</th>
                  {DAYS.map((d, di) => {
                    const allSelected = grid[di].every(Boolean);
                    return (
                      <th key={d} className="px-0.5 py-2 text-center">
                        <button
                          onClick={() => toggleDay(di)}
                          className={`cursor-pointer w-full rounded-lg px-2 py-1.5 text-xs font-semibold transition-all duration-150 border ${
                            allSelected
                              ? "bg-coffee-600 border-coffee-700 text-white shadow-sm"
                              : "bg-coffee-50 border-coffee-200 text-coffee-500 hover:bg-coffee-100"
                          }`}
                        >
                          {d}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {HOURS.map((hour, hi) => (
                  <tr key={hour}>
                    <td className="px-2 py-0.5 text-xs font-mono text-coffee-500">
                      {String(hour).padStart(2, "0")}:00
                    </td>
                    {DAYS.map((_, di) => (
                      <td key={di} className="px-0.5 py-0.5">
                        <button
                          onClick={() => toggleCell(di, hi)}
                          className={`cursor-pointer w-full h-8 rounded-lg transition-all duration-150 border ${
                            grid[di][hi]
                              ? "bg-coffee-600 border-coffee-700 shadow-sm"
                              : "bg-coffee-50 border-coffee-100 hover:bg-coffee-100"
                          }`}
                          title={`${DAYS[di]} ${String(hour).padStart(2, "0")}:00 — ${grid[di][hi] ? "Disponibil" : "Indisponibil"}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-3 flex items-center gap-4 text-xs text-coffee-400">
          <div className="flex items-center gap-1.5">
            <div className="h-4 w-4 rounded bg-coffee-600" />
            <span>Disponibil</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-4 w-4 rounded bg-coffee-50 border border-coffee-100" />
            <span>Indisponibil</span>
          </div>
        </div>
      </div>
    </div>
  );
}
