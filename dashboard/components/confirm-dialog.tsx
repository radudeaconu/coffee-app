"use client";

interface Props {
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel?: string;
}

export default function ConfirmDialog({ title, message, onConfirm, onCancel, confirmLabel = "Sterge" }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-coffee-200">
        <h3 className="text-lg font-semibold text-coffee-900">{title}</h3>
        <p className="mt-2 text-sm text-coffee-500">{message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onCancel} className="cursor-pointer rounded-xl border border-coffee-200 px-4 py-2 text-sm font-medium text-coffee-600 hover:bg-coffee-50 transition-colors">Anuleaza</button>
          <button onClick={onConfirm} className="cursor-pointer rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors">{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
