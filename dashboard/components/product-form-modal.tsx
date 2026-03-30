"use client";

import { FormEvent, useState } from "react";
import { Product } from "@/lib/types";
import api from "@/lib/api";

interface Props {
  product?: Product;
  onSave: (product: Product) => void;
  onClose: () => void;
}

export default function ProductFormModal({ product, onSave, onClose }: Props) {
  const isEdit = !!product;
  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [price, setPrice] = useState(product?.price ?? "");
  const [category, setCategory] = useState(product?.category ?? "coffee");
  const [imageUrl, setImageUrl] = useState(product?.image_url ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const payload = { name, description: description || null, price: Number(price), category, image_url: imageUrl || null };
    try {
      if (isEdit) { const { data } = await api.put(`/menu/${product.id}`, payload); onSave(data); }
      else { const { data } = await api.post("/menu/", payload); onSave(data); }
    } catch (err: any) { setError(err?.response?.data?.detail || "Eroare la salvare"); } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-coffee-200">
        <div className="border-b border-coffee-100 px-6 py-4">
          <h2 className="text-lg font-semibold text-coffee-900">{isEdit ? "Editeaza Produs" : "Produs Nou"}</h2>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-4">
          {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">Nume</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">Descriere</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-coffee-600">Pret (lei)</label>
              <input type="number" step="0.01" min="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-coffee-600">Categorie</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors">
                <option value="coffee">Cafea</option>
                <option value="tea">Ceai</option>
                <option value="pastry">Patiserie</option>
                <option value="smoothie">Smoothie</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-coffee-600">URL Imagine</label>
            <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://..." className="w-full rounded-xl border border-coffee-200 px-3 py-2 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors" />
          </div>
        </form>
        <div className="flex justify-end gap-3 border-t border-coffee-100 px-6 py-4">
          <button onClick={onClose} className="cursor-pointer rounded-xl border border-coffee-200 px-4 py-2 text-sm font-medium text-coffee-600 hover:bg-coffee-50 transition-colors">Anuleaza</button>
          <button
            onClick={(e) => { const form = (e.target as HTMLElement).closest(".rounded-2xl")?.querySelector("form"); form?.requestSubmit(); }}
            disabled={saving}
            className="cursor-pointer rounded-xl bg-coffee-600 px-4 py-2 text-sm font-semibold text-white hover:bg-coffee-700 disabled:opacity-50 transition-colors"
          >
            {saving ? "Se salveaza..." : isEdit ? "Actualizeaza" : "Creeaza"}
          </button>
        </div>
      </div>
    </div>
  );
}
