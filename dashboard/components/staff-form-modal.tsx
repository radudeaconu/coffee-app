"use client";

import { FormEvent, useState } from "react";
import { User } from "@/lib/types";
import api from "@/lib/api";

interface Props {
  onSave: (user: User) => void;
  onClose: () => void;
}

export default function StaffFormModal({ onSave, onClose }: Props) {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"staff" | "owner">("staff");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true); setError("");
    try { const { data } = await api.post("/users/staff", { email, password, full_name: fullName, role }); onSave(data); }
    catch (err: any) { setError(err?.response?.data?.detail || "Eroare la creare cont"); } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-coffee-200">
        <div className="border-b border-coffee-100 px-6 py-4">
          <h2 className="text-lg font-semibold text-coffee-900">Adauga Membru Echipa</h2>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-4">
          {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">Nume complet</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">Email</label>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">Parola</label>
            <input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minim 8 caractere" className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">Rol</label>
            <select value={role} onChange={(e) => setRole(e.target.value as "staff" | "owner")} className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors">
              <option value="staff">Staff</option>
              <option value="owner">Owner</option>
            </select>
          </div>
        </form>
        <div className="flex justify-end gap-3 border-t border-coffee-100 px-6 py-4">
          <button onClick={onClose} className="cursor-pointer rounded-xl border border-coffee-200 px-4 py-2 text-sm font-medium text-coffee-600 hover:bg-coffee-50 transition-colors">Anuleaza</button>
          <button
            onClick={(e) => { const form = (e.target as HTMLElement).closest(".rounded-2xl")?.querySelector("form"); form?.requestSubmit(); }}
            disabled={saving}
            className="cursor-pointer rounded-xl bg-coffee-600 px-4 py-2 text-sm font-semibold text-white hover:bg-coffee-700 disabled:opacity-50 transition-colors"
          >
            {saving ? "Se creeaza..." : "Creeaza"}
          </button>
        </div>
      </div>
    </div>
  );
}
