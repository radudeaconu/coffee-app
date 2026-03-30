import React, { createContext, useContext, useState, useCallback } from "react";

type ToastState = { message: string; visible: boolean };

type ToastContextType = {
  toast: ToastState;
  showToast: (message: string) => void;
};

const ToastContext = createContext<ToastContextType>({
  toast: { message: "", visible: false },
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState>({ message: "", visible: false });

  const showToast = useCallback((message: string) => {
    setToast({ message, visible: true });
    setTimeout(() => setToast({ message: "", visible: false }), 2000);
  }, []);

  return React.createElement(
    ToastContext.Provider,
    { value: { toast, showToast } },
    children
  );
}
