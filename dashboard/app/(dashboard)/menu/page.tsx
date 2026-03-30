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
      const { data } = await api.get("/menu/", {
        params: { include_unavailable: true },
      });
      setProducts(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  function handleSave(saved: Product) {
    setProducts((prev) => {
      const idx = prev.findIndex((p) => p.id === saved.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = saved;
        return updated;
      }
      return [saved, ...prev];
    });
    setShowForm(false);
    setEditProduct(undefined);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.delete(`/menu/${deleteTarget.id}`);
      setProducts((prev) =>
        prev.map((p) =>
          p.id === deleteTarget.id ? { ...p, is_available: false } : p
        )
      );
    } catch {
      // ignore
    }
    setDeleteTarget(null);
  }

  async function toggleAvailability(product: Product) {
    try {
      const { data } = await api.put(`/menu/${product.id}`, {
        is_available: !product.is_available,
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === data.id ? data : p))
      );
    } catch {
      // ignore
    }
  }

  const filtered =
    filter === "all" ? products : products.filter((p) => p.category === filter);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Menu Management</h1>
          <p className="mt-1 text-sm text-gray-500">
            {products.length} products
          </p>
        </div>
        <button
          onClick={() => {
            setEditProduct(undefined);
            setShowForm(true);
          }}
          className="rounded-lg bg-amber-800 px-4 py-2 text-sm font-medium text-white hover:bg-amber-900"
        >
          + Add Product
        </button>
      </div>

      {/* Category filter */}
      <div className="mt-4 flex gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
              filter === cat
                ? "bg-amber-800 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-12 flex justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-amber-800 border-t-transparent" />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <div
              key={product.id}
              className={`rounded-xl border bg-white overflow-hidden transition-opacity ${
                product.is_available
                  ? "border-gray-200"
                  : "border-red-200 opacity-60"
              }`}
            >
              {product.image_url && (
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="h-36 w-full object-cover"
                />
              )}
              <div className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {product.name}
                    </h3>
                    <p className="text-xs text-gray-500 capitalize">
                      {product.category}
                    </p>
                  </div>
                  <span className="text-lg font-bold text-amber-800">
                    ${Number(product.price).toFixed(2)}
                  </span>
                </div>
                {product.description && (
                  <p className="mt-2 text-sm text-gray-500 line-clamp-2">
                    {product.description}
                  </p>
                )}
                <div className="mt-4 flex items-center justify-between">
                  <button
                    onClick={() => toggleAvailability(product)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      product.is_available
                        ? "bg-green-100 text-green-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {product.is_available ? "Available" : "Unavailable"}
                  </button>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setEditProduct(product);
                        setShowForm(true);
                      }}
                      className="text-sm text-gray-500 hover:text-gray-900"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => setDeleteTarget(product)}
                      className="text-sm text-red-500 hover:text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <ProductFormModal
          product={editProduct}
          onSave={handleSave}
          onClose={() => {
            setShowForm(false);
            setEditProduct(undefined);
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete Product"
          message={`Are you sure you want to delete "${deleteTarget.name}"? This will mark it as unavailable.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
