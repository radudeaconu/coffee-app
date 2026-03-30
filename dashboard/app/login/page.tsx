"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthProvider, useAuth } from "@/lib/auth-context";

function LoginForm() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
      router.replace("/dashboard");
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail || err?.message || "Autentificare esuata";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-coffee-100 via-cream to-coffee-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-coffee-600 shadow-lg shadow-coffee-600/30">
            <svg className="h-7 w-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-coffee-900">Panou Administrare</h1>
          <p className="mt-1 text-sm text-coffee-500">
            Autentificare pentru echipa Coffee Chain
          </p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-coffee-200 bg-white p-6 shadow-sm space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-coffee-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@coffeechain.ro"
              className="w-full rounded-xl border border-coffee-200 px-3 py-2.5 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-coffee-700">
              Parola
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-coffee-200 px-3 py-2.5 text-sm focus:border-coffee-600 focus:outline-none focus:ring-1 focus:ring-coffee-600 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full cursor-pointer rounded-xl bg-coffee-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-coffee-700 focus:outline-none focus:ring-2 focus:ring-coffee-600 focus:ring-offset-2 disabled:opacity-50 transition-colors duration-200"
          >
            {loading ? "Se autentifica..." : "Autentificare"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <AuthProvider>
      <LoginForm />
    </AuthProvider>
  );
}
