"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Location, User } from "@/lib/types";
import api from "@/lib/api";
import LocationFormModal from "@/components/location-form-modal";
import StaffFormModal from "@/components/staff-form-modal";

export default function SettingsPage() {
  const { user } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [locations, setLocations] = useState<Location[]>([]);
  const [showLocationForm, setShowLocationForm] = useState(false);
  const [editLocation, setEditLocation] = useState<Location | undefined>();
  const [staffMembers, setStaffMembers] = useState<User[]>([]);
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [updatingRole, setUpdatingRole] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role === "owner") {
      api.get("/locations/").then(({ data }) => setLocations(data)).catch(() => {});
      api.get("/users/staff").then(({ data }) => setStaffMembers(data)).catch(() => {});
    }
  }, [user?.role]);

  async function updateProfile() {
    setSaving(true); setSaved(false);
    try { await api.put("/users/me", { full_name: fullName }); setSaved(true); setTimeout(() => setSaved(false), 3000); } catch { /* ignore */ } finally { setSaving(false); }
  }

  function handleLocationSave(loc: Location) {
    setLocations((prev) => { const idx = prev.findIndex((l) => l.id === loc.id); if (idx >= 0) { const u = [...prev]; u[idx] = loc; return u; } return [...prev, loc]; });
    setShowLocationForm(false); setEditLocation(undefined);
  }

  function handleStaffSave(newUser: User) { setStaffMembers((prev) => [...prev, newUser]); setShowStaffForm(false); }

  async function toggleRole(member: User) {
    const newRole = member.role === "staff" ? "owner" : "staff";
    setUpdatingRole(member.id);
    try { const { data } = await api.put(`/users/${member.id}/role`, { role: newRole }); setStaffMembers((prev) => prev.map((m) => m.id === data.id ? data : m)); } catch { /* ignore */ } finally { setUpdatingRole(null); }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-coffee-900">Setari</h1>
      <p className="mt-1 text-sm text-coffee-400">Gestioneaza profilul si setarile</p>

      <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-coffee-900">Profil</h2>
        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">Email</label>
            <input disabled value={user?.email ?? ""} className="w-full rounded-xl border border-coffee-100 bg-coffee-50 px-3 py-2 text-sm text-coffee-400" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">Nume complet</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">Rol</label>
            <span className="inline-block rounded-full bg-coffee-100 px-3 py-1 text-sm font-medium text-coffee-700 capitalize">{user?.role}</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={updateProfile} disabled={saving} className="cursor-pointer rounded-xl bg-coffee-600 px-4 py-2 text-sm font-semibold text-white hover:bg-coffee-700 disabled:opacity-50 transition-colors">
              {saving ? "Se salveaza..." : "Salveaza"}
            </button>
            {saved && <span className="text-sm text-emerald-600">Salvat!</span>}
          </div>
        </div>
      </div>

      {user?.role === "owner" && (
        <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-coffee-900">Echipa</h2>
            <button onClick={() => setShowStaffForm(true)} className="cursor-pointer rounded-xl bg-coffee-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-coffee-700 transition-colors">+ Adauga</button>
          </div>
          <div className="mt-4 divide-y divide-coffee-50 rounded-xl border border-coffee-200">
            {staffMembers.length === 0 && <p className="px-4 py-6 text-center text-sm text-coffee-300">Niciun membru</p>}
            {staffMembers.map((member) => (
              <div key={member.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-coffee-900">{member.full_name}</p>
                  <p className="text-xs text-coffee-400">{member.email}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-block rounded-full bg-coffee-100 px-2.5 py-0.5 text-xs font-semibold text-coffee-700 capitalize">{member.role}</span>
                  {member.id !== user?.id && (
                    <button onClick={() => toggleRole(member)} disabled={updatingRole === member.id} className="cursor-pointer text-sm text-coffee-500 hover:text-coffee-700 disabled:opacity-50 transition-colors">
                      {updatingRole === member.id ? "..." : member.role === "staff" ? "Fa Owner" : "Fa Staff"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {user?.role === "owner" && (
        <div className="mt-8 rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-coffee-900">Locatii</h2>
            <button onClick={() => { setEditLocation(undefined); setShowLocationForm(true); }} className="cursor-pointer rounded-xl bg-coffee-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-coffee-700 transition-colors">+ Adauga</button>
          </div>
          <div className="mt-4 divide-y divide-coffee-50 rounded-xl border border-coffee-200">
            {locations.length === 0 && <p className="px-4 py-6 text-center text-sm text-coffee-300">Nicio locatie</p>}
            {locations.map((loc) => (
              <div key={loc.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-coffee-900">{loc.name}</p>
                  <p className="text-xs text-coffee-400">{loc.address}</p>
                </div>
                <button onClick={() => { setEditLocation(loc); setShowLocationForm(true); }} className="cursor-pointer text-sm text-coffee-500 hover:text-coffee-700 transition-colors">Editeaza</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {showStaffForm && <StaffFormModal onSave={handleStaffSave} onClose={() => setShowStaffForm(false)} />}
      {showLocationForm && <LocationFormModal location={editLocation} onSave={handleLocationSave} onClose={() => { setShowLocationForm(false); setEditLocation(undefined); }} />}
    </div>
  );
}
