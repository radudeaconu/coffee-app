"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { Product } from "@/lib/types";
import ProductFormModal from "@/components/product-form-modal";
import ConfirmDialog from "@/components/confirm-dialog";

export default function MenuPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const categories = ["all", ...Array.from(new Set(products.map((p) => p.category)))];

  const fetchProducts = useCallback(async () => {
    try {
      const { data } = await api.get("/menu/", { params: { include_unavailable: true } });
      setProducts(data);
    } catch { /* ignore */ } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  function handleSave(saved: Product) {
    setProducts((prev) => {
      const idx = prev.findIndex((p) => p.id === saved.id);
      if (idx >= 0) { const u = [...prev]; u[idx] = saved; return u; }
      return [saved, ...prev];
    });
    setShowForm(false);
    setEditProduct(undefined);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try { await api.delete(`/menu/${deleteTarget.id}`); setProducts((prev) => prev.map((p) => p.id === deleteTarget.id ? { ...p, is_available: false } : p)); } catch { /* ignore */ }
    setDeleteTarget(null);
  }

  async function toggleAvailability(product: Product) {
    try { const { data } = await api.put(`/menu/${product.id}`, { is_available: !product.is_available }); setProducts((prev) => prev.map((p) => p.id === data.id ? data : p)); } catch { /* ignore */ }
  }

  const filtered = filter === "all" ? products : products.filter((p) => p.category === filter);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-coffee-900">Gestionare Meniu</h1>
          <p className="mt-1 text-sm text-coffee-400">{products.length} produse</p>
        </div>
        <button
          onClick={() => { setEditProduct(undefined); setShowForm(true); }}
          className="cursor-pointer rounded-xl bg-coffee-600 px-4 py-2 text-sm font-semibold text-white hover:bg-coffee-700 transition-colors"
        >
          + Produs Nou
        </button>
      </div>

      <div className="mt-4 flex gap-2 flex-wrap">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-sm font-medium capitalize transition-colors duration-200 ${
              filter === cat
                ? "bg-coffee-600 text-white shadow-sm"
                : "bg-white text-coffee-500 border border-coffee-200 hover:bg-coffee-50"
            }`}
          >
            {cat === "all" ? "Toate" : cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-12 flex justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-coffee-600 border-t-transparent" />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <div
              key={product.id}
              className={`rounded-2xl border bg-white overflow-hidden transition-all duration-200 hover:shadow-md ${
                product.is_available ? "border-coffee-200" : "border-red-200 opacity-60"
              }`}
            >
              {product.image_url && (
                <img src={product.image_url} alt={product.name} className="h-36 w-full object-cover" />
              )}
              <div className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-coffee-900">{product.name}</h3>
                    <p className="text-xs text-coffee-400 capitalize">{product.category}</p>
                  </div>
                  <span className="text-lg font-bold text-coffee-600">{Number(product.price).toFixed(2)} lei</span>
                </div>
                {product.description && (
                  <p className="mt-2 text-sm text-coffee-400 line-clamp-2">{product.description}</p>
                )}
                <div className="mt-4 flex items-center justify-between">
                  <button
                    onClick={() => toggleAvailability(product)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      product.is_available ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                    }`}
                  >
                    {product.is_available ? "Disponibil" : "Indisponibil"}
                  </button>
                  <div className="flex gap-2">
                    <button onClick={() => { setEditProduct(product); setShowForm(true); }} className="cursor-pointer text-sm text-coffee-400 hover:text-coffee-700 transition-colors">Editeaza</button>
                    <button onClick={() => setDeleteTarget(product)} className="cursor-pointer text-sm text-red-400 hover:text-red-600 transition-colors">Sterge</button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && <ProductFormModal product={editProduct} onSave={handleSave} onClose={() => { setShowForm(false); setEditProduct(undefined); }} />}
      {deleteTarget && <ConfirmDialog title="Sterge produs" message={`Esti sigur ca vrei sa stergi "${deleteTarget.name}"? Produsul va fi marcat ca indisponibil.`} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />}
    </div>
  );
}
