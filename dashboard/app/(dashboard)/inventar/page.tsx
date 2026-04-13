"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { Location } from "@/lib/types";
import StatCard from "@/components/stat-card";

interface HeatmapRow {
  hour_slot: number;
  predicted_quantity: number;
  confidence: number;
}

interface HappyHourSuggestion {
  start_hour: string;
  end_hour: string;
  avg_predicted_quantity: number;
  suggested_discount_percent: number;
  reason: string;
}

interface DemandHeatmap {
  location_id: string;
  target_date: string;
  heatmap: Record<string, number>;
  peak_hours: [number, number][];
}

interface HappyHourResponse {
  location_id: string;
  target_date: string;
  suggestions: HappyHourSuggestion[];
}

export default function InventarPage() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string>("");
  const [heatmap, setHeatmap] = useState<DemandHeatmap | null>(null);
  const [happyHour, setHappyHour] = useState<HappyHourResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get("/locations/").then(({ data }) => {
      setLocations(data);
      if (data.length > 0) setSelectedLocation(data[0].id);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedLocation) return;
    setLoading(true);
    setError(null);
    const today = new Date().toISOString().split("T")[0];
    Promise.all([
      api.get("/forecasts/demand", { params: { location_id: selectedLocation, target_date: today } }),
      api.get("/forecasts/happy-hour", { params: { location_id: selectedLocation, target_date: today } }),
    ])
      .then(([hmRes, hhRes]) => {
        setHeatmap(hmRes.data);
        setHappyHour(hhRes.data);
      })
      .catch(() => setError("Nu s-au putut încărca datele de prognoză. Rulați refresh pentru a genera previziuni."))
      .finally(() => setLoading(false));
  }, [selectedLocation]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await api.post("/forecasts/refresh");
      // Reload after refresh
      if (selectedLocation) {
        const today = new Date().toISOString().split("T")[0];
        const [hmRes, hhRes] = await Promise.all([
          api.get("/forecasts/demand", { params: { location_id: selectedLocation, target_date: today } }),
          api.get("/forecasts/happy-hour", { params: { location_id: selectedLocation, target_date: today } }),
        ]);
        setHeatmap(hmRes.data);
        setHappyHour(hhRes.data);
        setError(null);
      }
    } catch {
      setError("Eroare la refresh prognoze.");
    } finally {
      setRefreshing(false);
    }
  }

  const heatmapEntries = heatmap
    ? Object.entries(heatmap.heatmap)
        .map(([h, qty]) => ({ hour: Number(h), qty }))
        .sort((a, b) => a.hour - b.hour)
    : [];

  const maxQty = heatmapEntries.length > 0 ? Math.max(...heatmapEntries.map(e => e.qty)) : 1;
  const peakHoursSet = new Set(
    (heatmap?.peak_hours ?? []).flatMap(([s, e]) => Array.from({ length: e - s }, (_, i) => s + i))
  );

  const totalPredicted = heatmapEntries.reduce((s, e) => s + e.qty, 0);
  const peakCount = heatmapEntries.filter(e => peakHoursSet.has(e.hour)).length;

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-coffee-900">Inventar Predictiv</h1>
          <p className="mt-1 text-sm text-coffee-400">Prognoza cererii pe baza istoricului de comenzi</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={selectedLocation}
            onChange={(e) => setSelectedLocation(e.target.value)}
            className="rounded-lg border border-coffee-200 bg-white px-3 py-2 text-sm text-coffee-900 focus:outline-none focus:ring-2 focus:ring-coffee-500"
          >
            {locations.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="cursor-pointer rounded-lg bg-coffee-600 px-4 py-2 text-sm font-semibold text-white hover:bg-coffee-700 disabled:opacity-50 transition-colors"
          >
            {refreshing ? "Se procesează..." : "Refresh Prognoze"}
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Comenzi Prognozate Azi" value={loading ? "—" : Math.round(totalPredicted).toString()} color="coffee" icon="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        <StatCard title="Intervale de Vârf" value={loading ? "—" : `${peakCount}`} subtitle="ore cu cerere ridicată" color="amber" icon="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
        <StatCard title="Sugestii Happy Hour" value={loading ? "—" : (happyHour?.suggestions.length ?? 0).toString()} subtitle="intervale cu cerere scăzută" color="blue" icon="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        <StatCard title="Prognoze Generate" value={loading ? "—" : heatmapEntries.length.toString()} subtitle="sloturi orare" color="green" icon="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="mt-8 flex justify-center py-12 text-coffee-400 text-sm">Se încarcă prognozele...</div>
      )}

      {!loading && heatmapEntries.length > 0 && (
        <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-coffee-900 mb-6">Prognoza Cererii pe Ore — Astăzi</h2>
          <div className="space-y-3">
            {heatmapEntries.map(({ hour, qty }) => {
              const isPeak = peakHoursSet.has(hour);
              const pct = maxQty > 0 ? (qty / maxQty) * 100 : 0;
              return (
                <div key={hour} className="flex items-center gap-4">
                  <div className="w-16 shrink-0 text-right">
                    <span className="text-sm font-medium text-coffee-700">{String(hour).padStart(2, "0")}:00</span>
                  </div>
                  <div className="flex-1">
                    <div className="h-4 rounded-full bg-coffee-100">
                      <div
                        className={`h-4 rounded-full transition-all ${isPeak ? "bg-amber-500" : "bg-coffee-400"}`}
                        style={{ width: `${Math.max(pct, 2)}%` }}
                      />
                    </div>
                  </div>
                  <div className="w-24 text-right">
                    <span className="text-sm text-coffee-600">{qty.toFixed(1)} comenzi</span>
                  </div>
                  {isPeak && (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">Vârf</span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-coffee-400">
            Intervalele portocalii sunt ore de vârf identificate automat din istoricul comenzilor.
          </p>
        </div>
      )}

      {!loading && (happyHour?.suggestions.length ?? 0) > 0 && (
        <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-coffee-900 mb-4">Oportunități Happy Hour</h2>
          <p className="text-xs text-coffee-400 mb-4">
            Intervale cu cerere scăzută unde o promoție ar putea crește vânzările. Activați-le din pagina <strong>Prețuri Dinamice</strong>.
          </p>
          <div className="space-y-3">
            {happyHour!.suggestions.map((s, i) => (
              <div key={i} className="flex items-center justify-between rounded-xl bg-coffee-50 p-4">
                <div>
                  <p className="text-sm font-semibold text-coffee-900">
                    {String(s.start_hour).padStart(2, "0")}:00 – {String(s.end_hour).padStart(2, "0")}:00
                  </p>
                  <p className="text-xs text-coffee-400 mt-0.5">{s.reason}</p>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                  -{s.suggested_discount_percent}% sugerat
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && !error && heatmapEntries.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-coffee-200 p-12 text-center">
          <p className="text-coffee-500 font-medium">Nu există prognoze pentru această locație.</p>
          <p className="text-sm text-coffee-400 mt-2">Apasă <strong>Refresh Prognoze</strong> pentru a genera previziunile din istoricul comenzilor.</p>
        </div>
      )}
    </div>
  );
}
