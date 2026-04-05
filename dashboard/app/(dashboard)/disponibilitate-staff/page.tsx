"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { User, StaffAvailability } from "@/lib/types";

const DAYS = ["Luni", "Marti", "Miercuri", "Joi", "Vineri", "Sambata", "Duminica"];
const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 7:00 - 20:00

function getWeekMonday(offset: number): string {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? 1 - 7 : 1 - day;
  d.setDate(d.getDate() + diff + offset * 7);
  return d.toISOString().split("T")[0];
}

function gridFromSlots(slots: StaffAvailability[]): boolean[][] {
  const g = Array.from({ length: 7 }, () => Array(14).fill(false));
  for (const slot of slots) {
    const [sh] = slot.start_time.split(":").map(Number);
    const [eh] = slot.end_time.split(":").map(Number);
    for (let h = sh; h < eh; h++) {
      const idx = h - 7;
      if (idx >= 0 && idx < 14) g[slot.day_of_week][idx] = true;
    }
  }
  return g;
}

function slotsFromGrid(grid: boolean[][], weekDate: string) {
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
  return { week_start_date: weekDate, slots };
}

export default function DisponibilitateStaffPage() {
  const [staffList, setStaffList] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const weekDate = getWeekMonday(weekOffset);

  const [grid, setGrid] = useState<boolean[][]>(() =>
    Array.from({ length: 7 }, () => Array(14).fill(false))
  );
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load staff list
  useEffect(() => {
    api
      .get("/users/staff")
      .then(({ data }) => {
        const staff = (data as User[]).filter((u) => u.role === "staff");
        setStaffList(staff);
        if (staff.length > 0) setSelectedUserId(staff[0].id);
      })
      .catch(() => setError("Nu s-au putut incarca angajatii."));
  }, []);

  // Load availability when user or week changes
  const loadAvailability = useCallback(async () => {
    if (!selectedUserId) return;
    setLoadingAvail(true);
    setError(null);
    try {
      const { data } = await api.get<StaffAvailability[]>("/availability/all", {
        params: { week_start_date: weekDate },
      });
      const userSlots = data.filter((s) => s.user_id === selectedUserId);
      setGrid(gridFromSlots(userSlots));
    } catch {
      setError("Nu s-a putut incarca disponibilitatea.");
      setGrid(Array.from({ length: 7 }, () => Array(14).fill(false)));
    } finally {
      setLoadingAvail(false);
    }
  }, [selectedUserId, weekDate]);

  useEffect(() => {
    loadAvailability();
    setSaved(false);
  }, [loadAvailability]);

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
    if (!selectedUserId) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/availability/staff/${selectedUserId}`, slotsFromGrid(grid, weekDate));
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      setError("Salvarea a esuat. Incearca din nou.");
    } finally {
      setSaving(false);
    }
  }

  const selectedUser = staffList.find((u) => u.id === selectedUserId);
  const totalHours = grid.reduce(
    (acc, day) => acc + day.filter(Boolean).length,
    0
  );

  return (
    <div>
      <h1 className="text-2xl font-bold text-coffee-900">Disponibilitate Angajati</h1>
      <p className="mt-1 text-sm text-coffee-400">Vizualizeaza si modifica disponibilitatea fiecarui angajat</p>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end">
        {/* Staff selector */}
        <div className="flex-1">
          <label className="block text-xs font-semibold text-coffee-500 mb-1.5 uppercase tracking-wide">
            Angajat
          </label>
          <select
            value={selectedUserId ?? ""}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="w-full rounded-xl border border-coffee-200 bg-white px-3 py-2.5 text-sm text-coffee-900 shadow-sm focus:border-coffee-500 focus:outline-none focus:ring-1 focus:ring-coffee-500"
          >
            {staffList.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} — {u.email}
              </option>
            ))}
          </select>
        </div>

        {/* Week navigation */}
        <div>
          <label className="block text-xs font-semibold text-coffee-500 mb-1.5 uppercase tracking-wide">
            Saptamana
          </label>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setWeekOffset((w) => w - 1)}
              className="cursor-pointer rounded-xl border border-coffee-200 bg-white px-3 py-2.5 text-coffee-600 hover:bg-coffee-50 transition-colors"
            >
              ←
            </button>
            <span className="min-w-[110px] text-center text-sm font-mono text-coffee-700 rounded-xl border border-coffee-200 bg-white px-3 py-2.5">
              {weekDate}
            </span>
            <button
              onClick={() => setWeekOffset((w) => w + 1)}
              className="cursor-pointer rounded-xl border border-coffee-200 bg-white px-3 py-2.5 text-coffee-600 hover:bg-coffee-50 transition-colors"
            >
              →
            </button>
          </div>
        </div>
      </div>

      {/* Grid card */}
      <div className="mt-6 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-1 flex-wrap gap-3">
          <div>
            <h2 className="text-lg font-semibold text-coffee-900">
              {selectedUser ? selectedUser.full_name : "—"}
            </h2>
            <p className="text-xs text-coffee-400 mt-0.5">
              {totalHours > 0
                ? `${totalHours} ore marcate ca disponibile`
                : "Nicio ora selectata"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {error && <span className="text-sm text-red-500">{error}</span>}
            {saved && <span className="text-sm text-emerald-600 font-medium">Salvat!</span>}
            <button
              onClick={saveAvailability}
              disabled={saving || !selectedUserId}
              className="cursor-pointer rounded-xl bg-coffee-600 px-4 py-2 text-sm font-semibold text-white hover:bg-coffee-700 disabled:opacity-50 transition-colors"
            >
              {saving ? "Se salveaza..." : "Salveaza"}
            </button>
          </div>
        </div>

        {loadingAvail ? (
          <div className="flex justify-center py-12">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-coffee-600 border-t-transparent" />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr>
                  <th className="w-16 px-2 py-2 text-left text-xs font-semibold text-coffee-400">Ora</th>
                  {DAYS.map((d, di) => {
                    const allSelected = grid[di].every(Boolean);
                    const someSelected = grid[di].some(Boolean);
                    return (
                      <th key={d} className="px-0.5 py-2 text-center">
                        <button
                          onClick={() => toggleDay(di)}
                          className={`cursor-pointer w-full rounded-lg px-2 py-1.5 text-xs font-semibold transition-all duration-150 border ${
                            allSelected
                              ? "bg-coffee-600 border-coffee-700 text-white shadow-sm"
                              : someSelected
                              ? "bg-coffee-200 border-coffee-300 text-coffee-700"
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
                  <tr key={hour} className="group">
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

        <div className="mt-4 flex items-center gap-6 text-xs text-coffee-400">
          <div className="flex items-center gap-1.5">
            <div className="h-4 w-4 rounded bg-coffee-600" />
            <span>Disponibil</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-4 w-4 rounded bg-coffee-50 border border-coffee-100" />
            <span>Indisponibil</span>
          </div>
          <span className="ml-auto">Click pe ziua din header pentru a selecta/deselecta tot ziua</span>
        </div>
      </div>
    </div>
  );
}
