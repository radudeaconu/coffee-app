import React, { createContext, useContext, useState } from "react";

export type CartItem = {
  id: string;
  name: string;
  price: number;
  image_url: string | null;
  quantity: number;
};

export type AppliedRedemption = {
  id: string;
  code: string;
  rewardName: string;
};

type CartState = {
  items: CartItem[];
  addItem: (product: Omit<CartItem, "quantity">, quantity?: number) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  getTotal: () => number;
  getItemCount: () => number;
  redemption: AppliedRedemption | null;
  applyRedemption: (r: AppliedRedemption) => void;
  clearRedemption: () => void;
};

const CartContext = createContext<CartState>({} as CartState);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [redemption, setRedemption] = useState<AppliedRedemption | null>(null);

  function addItem(product: Omit<CartItem, "quantity">, quantity = 1) {
    setItems((prev) => {
      const existing = prev.find((i) => i.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.id === product.id ? { ...i, quantity: i.quantity + quantity } : i
        );
      }
      return [...prev, { ...product, quantity }];
    });
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  function updateQuantity(id: string, quantity: number) {
    if (quantity <= 0) {
      removeItem(id);
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, quantity } : i))
    );
  }

  function clearCart() {
    setItems([]);
    setRedemption(null);
  }

  function getTotal() {
    return items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  }

  function getItemCount() {
    return items.reduce((sum, i) => sum + i.quantity, 0);
  }

  function applyRedemption(r: AppliedRedemption) {
    setRedemption(r);
  }

  function clearRedemption() {
    setRedemption(null);
  }

  return React.createElement(
    CartContext.Provider,
    {
      value: {
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        getTotal,
        getItemCount,
        redemption,
        applyRedemption,
        clearRedemption,
      },
    },
    children
  );
}

export function useCart() {
  return useContext(CartContext);
}
