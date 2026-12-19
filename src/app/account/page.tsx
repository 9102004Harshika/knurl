"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LockKeyhole, LogOut, UserRound } from "lucide-react";
import type { CustomerAccount } from "@/types";

type AccountMode = "login" | "register";

export default function AccountPage() {
  const router = useRouter();
  const [account, setAccount] = useState<CustomerAccount | null>(null);
  const [mode, setMode] = useState<AccountMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (new URLSearchParams(window.location.search).get("mode") === "create") {
      setMode("register");
    }
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Account service unavailable.");
        if (active) setAccount(data.user ?? null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Account service unavailable.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/auth/${mode === "register" ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "register" ? { name, email, password } : { email, password }
        ),
      });
      const data = (await response.json()) as {
        user?: CustomerAccount;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "Unable to continue.");
      if (!data.user) throw new Error("The account response was incomplete.");

      if (mode === "register") {
        setEmail(data.user.email);
        setPassword("");
        setMode("login");
        setNotice("Account created. Sign in to continue.");

        const params = new URLSearchParams(window.location.search);
        params.delete("mode");
        const query = params.toString();
        router.replace(query ? `/account?${query}` : "/account");
        return;
      }

      setAccount(data.user);
      window.dispatchEvent(new Event("knurl:auth-change"));
      const returnTo = new URLSearchParams(window.location.search).get("returnTo");
      router.push(
        returnTo?.startsWith("/") && !returnTo.startsWith("//")
          ? returnTo
          : "/"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to continue.");
    } finally {
      setSubmitting(false);
    }
  };

  const signOut = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to sign out.");
      setAccount(null);
      setPassword("");
      window.dispatchEvent(new Event("knurl:auth-change"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign out.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto w-full px-5 sm:px-10 py-14 sm:py-20">
      <div className="grid lg:grid-cols-12 border border-[var(--border)] bg-[var(--surface)]">
        <section className="lg:col-span-5 lacquer-chamber text-[#FAF9F7] p-8 sm:p-12 flex flex-col justify-between min-h-[300px]">
          <div className="space-y-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-[#E3D1D5]">
              Maison Knurl · Private client
            </p>
            <h1 className="font-serif font-light text-4xl sm:text-5xl leading-tight">
              Your collection, <span className="italic">kept close.</span>
            </h1>
            <p className="text-sm font-light leading-7 text-[#E4D5D8]/85">
              Sign in to place demo orders and see only the orders connected to your account.
            </p>
          </div>
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#D8C5C8] mt-10">
            Passwords are stored as salted scrypt hashes.
          </p>
        </section>

        <section className="lg:col-span-7 p-7 sm:p-12">
          {loading ? (
            <div className="py-16 text-center font-serif italic text-xl text-[var(--muted)]">
              Opening your account…
            </div>
          ) : account ? (
            <div className="max-w-lg mx-auto py-6 space-y-8">
              <div className="w-12 h-12 border border-[var(--border-strong)] flex items-center justify-center">
                <UserRound className="w-5 h-5 text-[var(--accent)]" strokeWidth={1.3} />
              </div>
              <div className="space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent)]">
                  Signed in · {account.role}
                </p>
                <h2 className="font-serif text-3xl font-light">{account.name}</h2>
                <p className="text-sm text-[var(--ink-secondary)]">{account.email}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => router.push("/orders")}
                  className="btn-maison min-h-11 inline-flex items-center gap-3 px-6 py-3 text-[10px]"
                >
                  View my orders <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void signOut()}
                  className="btn-atelier-outline min-h-11 inline-flex items-center gap-2 px-5 py-3 text-[10px] disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign out
                </button>
              </div>
              {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
            </div>
          ) : (
            <div className="max-w-lg mx-auto space-y-8">
              <div role="group" aria-label="Account options" className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={mode === "login"}
                  onClick={() => {
                    setError(null);
                    setMode("login");
                  }}
                  className={`min-h-11 px-4 py-3 text-[10px] uppercase tracking-[0.16em] ${
                    mode === "login" ? "btn-maison" : "btn-atelier-outline"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "register"}
                  onClick={() => {
                    setError(null);
                    setMode("register");
                  }}
                  className={`min-h-11 px-4 py-3 text-[10px] uppercase tracking-[0.16em] ${
                    mode === "register" ? "btn-maison" : "btn-atelier-outline"
                  }`}
                >
                  Create account
                </button>
              </div>

              <div className="space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--muted)]">
                  {mode === "register" ? "Create your account" : "Client sign-in"}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-light">
                  {mode === "register" ? "Join the ledger." : "Welcome back."}
                </h2>
              </div>

              {error && (
                <div role="alert" className="border-l-2 border-[var(--danger)] bg-[var(--surface-stone)] p-4 text-sm text-[var(--danger)]">
                  {error}
                </div>
              )}
              {notice && (
                <p role="status" className="border-l-2 border-[var(--live)] bg-[var(--surface-stone)] p-4 text-sm text-[var(--ink-secondary)]">
                  {notice}
                </p>
              )}

              <form onSubmit={submit} className="space-y-6">
                {mode === "register" && (
                  <AccountField
                    label="Name"
                    value={name}
                    onChange={setName}
                    autoComplete="name"
                    required
                  />
                )}
                <AccountField
                  label="Email"
                  type="email"
                  value={email}
                  onChange={setEmail}
                  autoComplete="email"
                  required
                />
                <AccountField
                  label="Password"
                  type="password"
                  value={password}
                  onChange={setPassword}
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  minLength={mode === "register" ? 12 : 1}
                  required
                />
                {mode === "register" && (
                  <p className="text-xs text-[var(--muted)]">
                    Use at least 12 characters. Password recovery and email verification are not yet configured.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-maison min-h-12 w-full inline-flex items-center justify-between px-6 py-4 text-[10px] disabled:opacity-50"
                >
                  <span>{submitting ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}</span>
                  {submitting ? (
                    <LockKeyhole className="w-4 h-4" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                </button>
              </form>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function AccountField({
  label,
  type = "text",
  value,
  onChange,
  autoComplete,
  minLength,
  required = false,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  minLength?: number;
  required?: boolean;
}) {
  return (
    <label className="block space-y-2">
      <span className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[var(--muted)]">
        {label} {required && <span className="text-[var(--accent)]">*</span>}
      </span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        minLength={minLength}
        required={required}
        className="w-full min-h-11 border-b border-[var(--border-strong)] bg-transparent py-2.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
      />
    </label>
  );
}
