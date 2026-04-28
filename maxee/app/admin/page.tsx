"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { KeyRound } from "lucide-react";

export default function AdminAccessPage() {
  const router = useRouter();
  const [accessCode, setAccessCode] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = accessCode.trim();
    if (!trimmed) {
      setError("Enter the admin access code to continue.");
      return;
    }

    setError("");
    router.push(`/admin/${encodeURIComponent(trimmed)}`);
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-24 pt-24 sm:px-10">
      <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
        Back to home
      </Link>

      <section className="mt-8 rounded-4xl border border-white/10 bg-white/3 p-8 sm:p-10">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2]">Admin</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
          Enter admin access code
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-zinc-300">
          Use the access code configured in MAXEE_ADMIN_ACCESS_CODE to open the
          dashboard. If you see a 404 after submitting, the code is missing or invalid.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              id="admin-access"
              name="access"
              type="password"
              autoComplete="off"
              value={accessCode}
              onChange={(event) => setAccessCode(event.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#050a11] py-2.5 pl-9 pr-3 text-sm text-white outline-none transition-colors placeholder:text-zinc-500 focus:border-[#8fc6f2]/55"
              placeholder="Enter access code"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center rounded-xl border border-[#8fc6f2]/35 bg-[#1d3348] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#274665]"
          >
            Continue
          </button>
        </form>

        {error ? (
          <p className="mt-3 text-sm text-amber-200" role="status">
            {error}
          </p>
        ) : null}
      </section>
    </main>
  );
}
