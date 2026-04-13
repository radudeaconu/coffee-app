"use client";

import { useEffect, useState, useCallback } from "react";
import api from "@/lib/api";
import { Location } from "@/lib/types";
import StatCard from "@/components/stat-card";

interface PromotionRule {
  id: string;
  location_id: string | null;
  name: string;
  discount_percent: number;
  applicable_product_ids: string[] | null;
  start_hour: number;
  end_hour: number;
  days_of_week: number[];
  is_active: boolean;
  auto_suggested: boolean;
  created_by: string;
  created_at: string;
}

interface HappyHourSuggestion {
  start_hour: number;
  end_hour: number;
  avg_predicted_quantity: number;
  suggested_discount_percent: number;
  reason: string;
}

const DAY_LABELS = ["Lun", "Mar", "Mie", "Joi", "Vin", "Sâm", "Dum"];

function formatHour(h: number) {
  return `${String(h).padStart(2, "0")}:00`;
}

export default function PreturiPage() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string>("");
  const [promotions, setPromotions] = useState<PromotionRule[]>([]);
  const [suggestions, setSuggestions] = useState<HappyHourSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    api.get("/locations/").then(({ data }) => {
      setLocations(data);
      if (data.length > 0) setSelectedLocation(data[0].id);
    }).catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    if (!selectedLocation) return;
    setLoading(true);
    const today = new Date().toISOString().split("T")[0];
    try {
      const [promoRes, hhRes] = await Promise.all([
        api.get("/promotions/", { params: { location_id: selectedLocation } }),
        api.get("/forecasts/happy-hour", { params: { location_id: selectedLocation, target_date: today } }).catch(() => ({ data: { suggestions: [] } })),
      ]);
      setPromotions(promoRes.data);
      setSuggestions(hhRes.data.suggestions || []);
    } catch { /* ignore */ } finally { setLoading(false); }
  }, [selectedLocation]);

  useEffect(() => { loadData(); }, [loadData]);

  async function togglePromotion(promo: PromotionRule) {
    setToggling(promo.id);
    try {
      await api.put(`/promotions/${promo.id}`, { is_active: !promo.is_active });
      setPromotions((prev) => prev.map((p) => p.id === promo.id ? { ...p, is_active: !p.is_active } : p));
    } catch { /* ignore */ } finally { setToggling(null); }
  }

  async function deletePromotion(id: string) {
    if (!confirm("Ștergi această promoție?")) return;
    try {
      await api.delete(`/promotions/${id}`);
      setPromotions((prev) => prev.filter((p) => p.id !== id));
    } catch { /* ignore */ }
  }

  async function createFromSuggestion(s: HappyHourSuggestion) {
    setCreating(true);
    const dow = Array.from({ length: 7 }, (_, i) => i);
    try {
      const { data } = await api.post("/promotions/", {
        location_id: selectedLocation,
        name: `Happy Hour ${formatHour(s.start_hour)}–${formatHour(s.end_hour)}`,
        discount_percent: s.suggested_discount_percent,
        start_hour: s.start_hour,
        end_hour: s.end_hour,
        days_of_week: dow,
        is_active: false,
        auto_suggested: true,
      });
      setPromotions((prev) => [...prev, data]);
    } catch { /* ignore */ } finally { setCreating(false); }
  }

  const activeCount = promotions.filter((p) => p.is_active).length;

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-coffee-900">Prețuri Dinamice</h1>
          <p className="mt-1 text-sm text-coffee-400">Happy Hour și promoții gestionate de AI</p>
        </div>
        <select
          value={selectedLocation}
          onChange={(e) => setSelectedLocation(e.target.value)}
          className="rounded-lg border border-coffee-200 bg-white px-3 py-2 text-sm text-coffee-900 focus:outline-none focus:ring-2 focus:ring-coffee-500"
        >
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard title="Promoții Active" value={loading ? "—" : activeCount.toString()} color="green" icon="M13 10V3L4 14h7v7l9-11h-7z" />
        <StatCard title="Total Promoții" value={loading ? "—" : promotions.length.toString()} subtitle="configurate" color="coffee" icon="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        <StatCard title="Sugestii AI" value={loading ? "—" : suggestions.length.toString()} subtitle="intervale Happy Hour" color="amber" icon="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </div>

      {/* Suggestions from AI */}
      {!loading && suggestions.length > 0 && (
        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50/50 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-amber-800 mb-1 flex items-center gap-2">
            <svg className="h-5 w-5 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            Sugestii Happy Hour de la AI
          </h2>
          <p className="text-xs text-amber-600 mb-4">Intervale cu cerere scăzută identificate din prognoza de azi.</p>
          <div className="space-y-3">
            {suggestions.map((s, i) => (
              <div key={i} className="flex items-center justify-between rounded-xl bg-white border border-amber-200 p-4">
                <div>
                  <p className="text-sm font-semibold text-coffee-900">
                    {formatHour(s.start_hour)} – {formatHour(s.end_hour)} · -{s.suggested_discount_percent}%
                  </p>
                  <p className="text-xs text-coffee-400 mt-0.5">{s.reason}</p>
                </div>
                <button
                  onClick={() => createFromSuggestion(s)}
                  disabled={creating}
                  className="cursor-pointer rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 transition-colors"
                >
                  Adaugă promoție
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Promotions list */}
      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900 mb-4">Promoții Configurate</h2>

        {loading && <div className="py-8 text-center text-sm text-coffee-400">Se încarcă...</div>}

        {!loading && promotions.length === 0 && (
          <div className="rounded-xl border border-dashed border-coffee-200 p-8 text-center">
            <p className="text-coffee-400 text-sm">Nu există promoții configurate.</p>
            <p className="text-xs text-coffee-300 mt-1">Folosiți sugestiile AI de mai sus pentru a crea prima promoție.</p>
          </div>
        )}

        {!loading && promotions.length > 0 && (
          <div className="space-y-3">
            {promotions.map((p) => (
              <div key={p.id} className={`flex items-center justify-between rounded-xl p-4 transition-colors ${p.is_active ? "bg-emerald-50 border border-emerald-200" : "bg-coffee-50"}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-coffee-900">{p.name}</p>
                    {p.auto_suggested && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">AI</span>
                    )}
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${p.is_active ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                      {p.is_active ? "Activ" : "Inactiv"}
                    </span>
                  </div>
                  <p className="text-xs text-coffee-400 mt-0.5">
                    -{p.discount_percent}% · {formatHour(p.start_hour)}–{formatHour(p.end_hour)} ·{" "}
                    {p.days_of_week.map((d) => DAY_LABELS[d]).join(", ")}
                  </p>
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <button
                    onClick={() => togglePromotion(p)}
                    disabled={toggling === p.id}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      p.is_active
                        ? "bg-gray-200 text-gray-700 hover:bg-gray-300"
                        : "bg-emerald-600 text-white hover:bg-emerald-700"
                    }`}
                  >
                    {toggling === p.id ? "..." : p.is_active ? "Dezactivează" : "Activează"}
                  </button>
                  <button
                    onClick={() => deletePromotion(p.id)}
                    className="cursor-pointer rounded-lg px-2 py-1.5 text-xs text-red-500 hover:bg-red-50 transition-colors"
                  >
                    Șterge
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
