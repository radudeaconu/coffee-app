"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../../../lib/api";
import { Location, WeekSchedule, GeneratedShift } from "../../../lib/types";

const DAYS = ["Luni", "Marti", "Miercuri", "Joi", "Vineri", "Sambata", "Duminica"];

const STAFF_COLORS = [
  "bg-sky-200 text-sky-800",
  "bg-amber-200 text-amber-800",
  "bg-emerald-200 text-emerald-800",
  "bg-purple-200 text-purple-800",
  "bg-rose-200 text-rose-800",
  "bg-teal-200 text-teal-800",
  "bg-orange-200 text-orange-800",
  "bg-indigo-200 text-indigo-800",
  "bg-lime-200 text-lime-800",
  "bg-fuchsia-200 text-fuchsia-800",
];

function getMonday(d: Date): Date {
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d);
  monday.setDate(diff);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDateRo(d: Date): string {
  return d.toLocaleDateString("ro-RO", { day: "numeric", month: "short", year: "numeric" });
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Build time slots from shifts: collect all unique boundary times and create consecutive pairs */
function buildTimeSlots(shifts: GeneratedShift[]): string[] {
  if (shifts.length === 0) return [];

  const times = new Set<string>();
  for (const s of shifts) {
    times.add(s.start_time);
    times.add(s.end_time);
  }
  const sorted = Array.from(times).sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
  const slots: string[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    slots.push(`${sorted[i]}-${sorted[i + 1]}`);
  }
  return slots;
}

/** For a given day and time slot, find which staff are assigned */
function getStaffForSlot(
  shifts: GeneratedShift[],
  dayIndex: number,
  slotStart: string,
  slotEnd: string
): GeneratedShift[] {
  return shifts.filter((s) => {
    if (s.day_of_week !== dayIndex) return false;
    return s.start_time < slotEnd && s.end_time > slotStart;
  });
}

/** Calculate total hours per staff member */
function calcStaffHours(shifts: GeneratedShift[]): Record<string, number> {
  const hours: Record<string, number> = {};
  for (const s of shifts) {
    const duration = (timeToMinutes(s.end_time) - timeToMinutes(s.start_time)) / 60;
    hours[s.staff_name] = (hours[s.staff_name] ?? 0) + duration;
  }
  return hours;
}

export default function TurePage() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>("");
  const [weekStart, setWeekStart] = useState<Date>(getMonday(new Date()));
  const [schedule, setSchedule] = useState<WeekSchedule | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [useAi, setUseAi] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    api.get("/locations/").then((res) => {
      setLocations(res.data);
      if (res.data.length > 0 && !selectedLocationId) {
        setSelectedLocationId(res.data[0].id);
      }
    });
  }, []);

  const fetchSchedule = useCallback(async () => {
    if (!selectedLocationId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/schedules/", {
        params: {
          location_id: selectedLocationId,
          week_start_date: formatDate(weekStart),
        },
      });
      setSchedule(res.data);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === undefined) {
        // No schedule yet — show empty state
        setSchedule({
          location_id: selectedLocationId,
          location_name: "",
          week_start_date: formatDate(weekStart),
          shifts: [],
          generated_at: null,
        });
      } else {
        const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
        setError(detail || "Eroare la incarcarea programului");
      }
    } finally {
      setLoading(false);
    }
  }, [selectedLocationId, weekStart]);

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

  const handleGenerate = async () => {
    if (!selectedLocationId) return;
    setGenerating(true);
    setError(null);
    setSuccess(null);
    try {
      await api.post("/schedules/generate", {
        location_id: selectedLocationId,
        week_start_date: formatDate(weekStart),
        use_ai: useAi,
      });
      setSuccess(`Program generat cu succes (${useAi ? "AI" : "determinist"})!`);
      setTimeout(() => setSuccess(null), 4000);
      await fetchSchedule();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Eroare la generare";
      setError(msg);
    } finally {
      setGenerating(false);
    }
  };

  const prevWeek = () => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() - 7);
    setWeekStart(d);
  };
  const nextWeek = () => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + 7);
    setWeekStart(d);
  };

  const staffColorMap = useMemo(() => {
    if (!schedule) return {};
    const names = Array.from(new Set(schedule.shifts.map((s) => s.staff_name))).sort();
    const map: Record<string, string> = {};
    names.forEach((name, i) => {
      map[name] = STAFF_COLORS[i % STAFF_COLORS.length];
    });
    return map;
  }, [schedule]);

  const timeSlots = useMemo(() => {
    return schedule ? buildTimeSlots(schedule.shifts) : [];
  }, [schedule]);

  const staffHours = useMemo(() => {
    return schedule ? calcStaffHours(schedule.shifts) : {};
  }, [schedule]);

  const weekEndDate = new Date(weekStart);
  weekEndDate.setDate(weekEndDate.getDate() + 6);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-coffee-900">Planificare Ture</h1>
          <p className="mt-1 text-sm text-coffee-400">Program saptamanal optimizat per locatie</p>
        </div>
        <div className="flex items-center gap-3">
          {/* AI / Deterministic toggle */}
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <span className="text-xs font-medium text-coffee-500">Determinist</span>
            <button
              type="button"
              role="switch"
              aria-checked={useAi}
              onClick={() => setUseAi((v) => !v)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none ${
                useAi ? "bg-coffee-700" : "bg-coffee-300"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  useAi ? "translate-x-4.5" : "translate-x-0.5"
                }`}
              />
            </button>
            <span className="text-xs font-medium text-coffee-500">AI</span>
          </label>

          <button
            onClick={handleGenerate}
            disabled={generating || !selectedLocationId}
            className="rounded-xl bg-coffee-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-coffee-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {generating ? (
              <span className="flex items-center gap-2">
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Se genereaza...
              </span>
            ) : (
              `Genereaza program${useAi ? " (AI)" : ""}`
            )}
          </button>
        </div>
      </div>

      {/* Controls: location dropdown + week nav */}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-coffee-600">Locatie:</label>
          <select
            value={selectedLocationId}
            onChange={(e) => setSelectedLocationId(e.target.value)}
            className="rounded-xl border border-coffee-200 bg-white px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors"
          >
            {locations.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={prevWeek} className="rounded-lg border border-coffee-200 px-2 py-1 text-coffee-600 hover:bg-coffee-50 transition-colors">
            &larr;
          </button>
          <span className="text-sm font-medium text-coffee-700">
            {formatDateRo(weekStart)} — {formatDateRo(weekEndDate)}
          </span>
          <button onClick={nextWeek} className="rounded-lg border border-coffee-200 px-2 py-1 text-coffee-600 hover:bg-coffee-50 transition-colors">
            &rarr;
          </button>
        </div>
      </div>

      {/* Status messages */}
      {success && (
        <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Staff legend + hours summary */}
      {schedule && schedule.shifts.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {Object.entries(staffColorMap).map(([name, color]) => (
            <span key={name} className={`rounded-full px-3 py-1 text-xs font-semibold ${color}`}>
              {name}
              {staffHours[name] != null && (
                <span className="ml-1.5 opacity-70">{staffHours[name].toFixed(1)}h</span>
              )}
            </span>
          ))}
          <span className="rounded-full px-3 py-1 text-xs font-semibold bg-red-100 text-red-700 border border-dashed border-red-300">
            &#x21C4; Cross-locatie
          </span>
        </div>
      )}

      {/* Schedule grid */}
      {loading ? (
        <div className="mt-8 flex items-center justify-center py-12">
          <svg className="animate-spin h-8 w-8 text-coffee-400" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      ) : schedule && schedule.shifts.length > 0 ? (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-coffee-200 bg-white shadow-sm">
          <table className="w-full min-w-[800px]">
            <thead>
              <tr className="border-b border-coffee-100 bg-coffee-50/50">
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-coffee-400 w-28">Ora</th>
                {DAYS.map((d) => (
                  <th key={d} className="px-2 py-3 text-center text-xs font-semibold uppercase tracking-wider text-coffee-400">{d}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-coffee-50">
              {timeSlots.map((slot) => {
                const dashIdx = slot.lastIndexOf("-");
                const slotStart = slot.slice(0, dashIdx);
                const slotEnd = slot.slice(dashIdx + 1);
                return (
                  <tr key={slot} className="hover:bg-coffee-50/30 transition-colors">
                    <td className="px-4 py-3 text-sm font-medium text-coffee-600">{slot}</td>
                    {DAYS.map((_, di) => {
                      const staffShifts = getStaffForSlot(schedule.shifts, di, slotStart, slotEnd);
                      return (
                        <td key={di} className="px-2 py-2 text-center">
                          <div className="flex flex-wrap justify-center gap-1">
                            {staffShifts.map((s) => (
                              <span
                                key={s.id}
                                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${staffColorMap[s.staff_name] || "bg-gray-200 text-gray-700"} ${s.is_cross_location ? "border border-dashed border-red-400" : ""}`}
                              >
                                {s.staff_name}
                              </span>
                            ))}
                            {staffShifts.length === 0 && (
                              <span className="text-xs text-coffee-200">&mdash;</span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-8 rounded-2xl border-2 border-dashed border-coffee-200 bg-coffee-50/30 py-16 text-center">
          <div className="text-4xl mb-3">📋</div>
          <h3 className="text-lg font-semibold text-coffee-700">Niciun program generat</h3>
          <p className="mt-1 text-sm text-coffee-400">
            Selecteaza o locatie si apasa &quot;Genereaza program&quot; pentru a crea programul saptamanal.
          </p>
        </div>
      )}

      {/* Generation info */}
      {schedule?.generated_at && (
        <p className="mt-3 text-xs text-coffee-400 text-right">
          Generat la: {new Date(schedule.generated_at).toLocaleString("ro-RO")}
        </p>
      )}
    </div>
  );
}
