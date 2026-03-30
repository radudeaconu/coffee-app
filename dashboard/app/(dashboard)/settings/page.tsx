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
    setSaving(true);
    setSaved(false);
    try {
      await api.put("/users/me", { full_name: fullName });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  }

  function handleLocationSave(loc: Location) {
    setLocations((prev) => {
      const idx = prev.findIndex((l) => l.id === loc.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = loc;
        return updated;
      }
      return [...prev, loc];
    });
    setShowLocationForm(false);
    setEditLocation(undefined);
  }

  function handleStaffSave(newUser: User) {
    setStaffMembers((prev) => [...prev, newUser]);
    setShowStaffForm(false);
  }

  async function toggleRole(member: User) {
    const newRole = member.role === "staff" ? "owner" : "staff";
    setUpdatingRole(member.id);
    try {
      const { data } = await api.put(`/users/${member.id}/role`, { role: newRole });
      setStaffMembers((prev) => prev.map((m) => (m.id === data.id ? data : m)));
    } catch {
      // ignore
    } finally {
      setUpdatingRole(null);
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
      <p className="mt-1 text-sm text-gray-500">Manage your profile and store settings</p>

      {/* Profile Section */}
      <div className="mt-8 rounded-xl border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">Profile</h2>
        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              disabled
              value={user?.email ?? ""}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Full Name
            </label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-amber-800 focus:outline-none focus:ring-1 focus:ring-amber-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Role
            </label>
            <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-800 capitalize">
              {user?.role}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={updateProfile}
              disabled={saving}
              className="rounded-lg bg-amber-800 px-4 py-2 text-sm font-medium text-white hover:bg-amber-900 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
            {saved && (
              <span className="text-sm text-green-600">Saved!</span>
            )}
          </div>
        </div>
      </div>

      {/* Staff Section (owner only) */}
      {user?.role === "owner" && (
        <div className="mt-8 rounded-xl border border-gray-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Staff</h2>
            <button
              onClick={() => setShowStaffForm(true)}
              className="rounded-lg bg-amber-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-900"
            >
              + Add Staff
            </button>
          </div>
          <div className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-200">
            {staffMembers.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-gray-400">
                No staff members yet
              </p>
            )}
            {staffMembers.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">{member.full_name}</p>
                  <p className="text-xs text-gray-500">{member.email}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 capitalize">
                    {member.role}
                  </span>
                  {member.id !== user?.id && (
                    <button
                      onClick={() => toggleRole(member)}
                      disabled={updatingRole === member.id}
                      className="text-sm text-amber-800 hover:text-amber-900 disabled:opacity-50"
                    >
                      {updatingRole === member.id
                        ? "..."
                        : member.role === "staff"
                          ? "Make Owner"
                          : "Make Staff"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Locations Section (owner only) */}
      {user?.role === "owner" && (
        <div className="mt-8 rounded-xl border border-gray-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Locations</h2>
            <button
              onClick={() => {
                setEditLocation(undefined);
                setShowLocationForm(true);
              }}
              className="rounded-lg bg-amber-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-900"
            >
              + Add Location
            </button>
          </div>
          <div className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-200">
            {locations.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-gray-400">
                No locations yet
              </p>
            )}
            {locations.map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">{loc.name}</p>
                  <p className="text-xs text-gray-500">{loc.address}</p>
                </div>
                <button
                  onClick={() => {
                    setEditLocation(loc);
                    setShowLocationForm(true);
                  }}
                  className="text-sm text-amber-800 hover:text-amber-900"
                >
                  Edit
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {showStaffForm && (
        <StaffFormModal
          onSave={handleStaffSave}
          onClose={() => setShowStaffForm(false)}
        />
      )}

      {showLocationForm && (
        <LocationFormModal
          location={editLocation}
          onSave={handleLocationSave}
          onClose={() => {
            setShowLocationForm(false);
            setEditLocation(undefined);
          }}
        />
      )}
    </div>
  );
}
