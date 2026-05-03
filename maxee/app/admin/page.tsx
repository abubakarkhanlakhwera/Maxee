"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { KeyRound, Loader2, LogOut } from "lucide-react";
import type { Session } from "@supabase/supabase-js";

import type {
  AdminDashboardData,
  PromoCodeRow,
  UserFlowEventRow,
} from "@/lib/admin-data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type AdminResponse<T> = { data?: T; error?: string };

function formatDate(value?: string | null): string {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toLocaleString();
}

function PromoCodeTableRow({
  promo,
  onToggle,
  busy,
}: {
  promo: PromoCodeRow;
  onToggle: (promoId: string, nextActive: boolean) => void;
  busy: boolean;
}) {
  return (
    <tr className="border-b border-white/8 text-sm text-zinc-200">
      <td className="px-3 py-3 font-mono text-xs text-[#f8d9a4]">{promo.code}</td>
      <td className="px-3 py-3 text-zinc-300">{promo.description || "-"}</td>
      <td className="px-3 py-3 text-xs text-zinc-300">{promo.feature_key || "analytics"}</td>
      <td className="px-3 py-3 text-xs text-zinc-300">
        {promo.assigned_email || promo.assigned_user_id || "any signed-in user"}
      </td>
      <td className="px-3 py-3">{promo.redemption_count}</td>
      <td className="px-3 py-3">{promo.max_redemptions ?? "unlimited"}</td>
      <td className="px-3 py-3">
        {promo.grant_duration_days
          ? `${promo.grant_duration_days} days`
          : promo.grant_expires_at
            ? formatDate(promo.grant_expires_at)
            : "no expiry"}
      </td>
      <td className="px-3 py-3">{formatDate(promo.expires_at)}</td>
      <td className="px-3 py-3">
        <span
          className={`rounded-full px-2 py-1 text-xs ${
            promo.is_active
              ? "border border-emerald-300/30 bg-emerald-500/10 text-emerald-200"
              : "border border-zinc-300/20 bg-zinc-500/10 text-zinc-300"
          }`}
        >
          {promo.is_active ? "active" : "disabled"}
        </span>
      </td>
      <td className="px-3 py-3">
        <button
          type="button"
          onClick={() => onToggle(promo.id, !promo.is_active)}
          disabled={busy}
          className="rounded-lg border border-white/15 px-2 py-1 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/6 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {promo.is_active ? "Disable" : "Enable"}
        </button>
      </td>
    </tr>
  );
}

function FlowEventsTable({ events }: { events: UserFlowEventRow[] }) {
  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/3 p-5 text-sm text-zinc-400">
        No flow events captured yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/3">
      <table className="min-w-full border-collapse">
        <thead className="bg-black/20 text-left text-xs uppercase tracking-wide text-zinc-400">
          <tr>
            <th className="px-3 py-3">Time</th>
            <th className="px-3 py-3">Event</th>
            <th className="px-3 py-3">Path</th>
            <th className="px-3 py-3">Session</th>
            <th className="px-3 py-3">Promo</th>
            <th className="px-3 py-3">Metadata</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.id} className="border-b border-white/8 text-sm text-zinc-200">
              <td className="whitespace-nowrap px-3 py-3 text-zinc-300">
                {new Date(event.created_at).toLocaleString()}
              </td>
              <td className="px-3 py-3 font-mono text-xs text-[#8fc6f2]">
                {event.event_name || "unknown"}
              </td>
              <td className="px-3 py-3 text-zinc-300">{event.path || "-"}</td>
              <td className="px-3 py-3 font-mono text-xs text-zinc-400">
                {event.flow_session_id || "-"}
              </td>
              <td className="px-3 py-3 font-mono text-xs text-[#f8d9a4]">
                {event.promo_code || "-"}
              </td>
              <td className="max-w-[360px] px-3 py-3 font-mono text-xs text-zinc-400">
                {JSON.stringify(event.metadata || {})}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminPage() {
  const supabase = useMemo(() => {
    try {
      return getSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, []);

  const [supabaseError] = useState(() => {
    try {
      getSupabaseBrowserClient();
      return "";
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "Missing Supabase environment variables.";
    }
  });
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [notice, setNotice] = useState("");
  const [toggleBusyId, setToggleBusyId] = useState<string | null>(null);

  const [promoForm, setPromoForm] = useState({
    code: "",
    description: "",
    assignedEmail: "",
    assignedUserId: "",
    maxRedemptions: "",
    grantDurationDays: "",
    grantExpiresAt: "",
    expiresAt: "",
  });

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (!newSession) {
        setDashboard(null);
      }
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  const fetchDashboard = useCallback(async (accessToken: string) => {
    setDashboardLoading(true);
    setDashboardError("");

    try {
      const response = await fetch("/api/admin/dashboard", {
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      });

      const payload = (await response.json()) as AdminResponse<AdminDashboardData>;
      if (!response.ok) {
        if (response.status === 403 && supabase) {
          await supabase.auth.signOut();
        }
        throw new Error(payload.error || "Failed to load admin dashboard.");
      }

      setDashboard(payload.data ?? null);
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Failed to load admin dashboard.",
      );
    } finally {
      setDashboardLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    if (session?.access_token) {
      const refreshTimer = window.setTimeout(() => {
        void fetchDashboard(session.access_token);
      }, 0);

      return () => window.clearTimeout(refreshTimer);
    }
  }, [fetchDashboard, session?.access_token]);

  const handleEmailSignIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setSigningIn(true);
    setAuthError("");

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setAuthError(error.message);
    }

    setSigningIn(false);
  };

  const handleGoogleSignIn = async () => {
    if (!supabase) return;
    setSigningIn(true);
    setAuthError("");

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/admin`,
      },
    });

    if (error) {
      setAuthError(error.message);
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setDashboard(null);
  };

  const handlePromoSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session?.access_token) return;

    const maxRedemptions = promoForm.maxRedemptions
      ? Number.parseInt(promoForm.maxRedemptions, 10)
      : null;
    const grantDurationDays = promoForm.grantDurationDays
      ? Number.parseInt(promoForm.grantDurationDays, 10)
      : null;

    setNotice("");
    setDashboardError("");

    const response = await fetch("/api/admin/promo", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        code: promoForm.code,
        description: promoForm.description || undefined,
        assignedEmail: promoForm.assignedEmail || null,
        assignedUserId: promoForm.assignedUserId || null,
        maxRedemptions: Number.isFinite(maxRedemptions) ? maxRedemptions : null,
        grantDurationDays: Number.isFinite(grantDurationDays)
          ? grantDurationDays
          : null,
        grantExpiresAt: promoForm.grantExpiresAt || null,
        expiresAt: promoForm.expiresAt || null,
        isActive: true,
      }),
    });

    const payload = (await response.json()) as AdminResponse<unknown>;
    if (!response.ok) {
      setDashboardError(payload.error || "Failed to save promo code.");
      return;
    }

    setPromoForm({
      code: "",
      description: "",
      assignedEmail: "",
      assignedUserId: "",
      maxRedemptions: "",
      grantDurationDays: "",
      grantExpiresAt: "",
      expiresAt: "",
    });
    setNotice("Promo code saved successfully.");
    await fetchDashboard(session.access_token);
  };

  const handlePromoToggle = async (promoId: string, nextActive: boolean) => {
    if (!session?.access_token) return;
    setToggleBusyId(promoId);
    setNotice("");
    setDashboardError("");

    const response = await fetch(`/api/admin/promo/${promoId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ isActive: nextActive }),
    });

    const payload = (await response.json()) as AdminResponse<unknown>;
    if (!response.ok) {
      setDashboardError(payload.error || "Failed to update promo code status.");
      setToggleBusyId(null);
      return;
    }

    setNotice("Promo code status updated.");
    setToggleBusyId(null);
    await fetchDashboard(session.access_token);
  };

  if (supabaseError) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-24 pt-24 sm:px-10">
        <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
          Back to home
        </Link>
        <section className="mt-8 rounded-4xl border border-white/10 bg-white/3 p-8 sm:p-10">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2]">Admin</p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white">Admin setup missing</h1>
          <p className="mt-3 max-w-2xl text-sm text-zinc-300">
            {supabaseError}
          </p>
        </section>
      </main>
    );
  }

  if (authLoading) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-24 pt-24 sm:px-10">
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading admin session...
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-24 pt-24 sm:px-10">
        <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
          Back to home
        </Link>

        <section className="mt-8 rounded-4xl border border-white/10 bg-white/3 p-8 sm:p-10">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2]">Admin</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            Sign in to admin
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-zinc-300">
            Admin access is restricted to the approved account.
          </p>

          <form onSubmit={handleEmailSignIn} className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="email" className="text-sm text-zinc-300">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                placeholder="you@example.com"
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="password" className="text-sm text-zinc-300">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                placeholder="Enter your password"
                required
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#8fc6f2]/35 bg-[#1d3348] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#274665] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Sign in
              </button>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-5 py-2.5 text-sm font-semibold text-white/90 transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-70"
              >
                <KeyRound className="h-4 w-4" />
                Sign in with Google
              </button>
            </div>
          </form>

          {authError ? (
            <p className="mt-4 text-sm text-amber-200" role="status">
              {authError}
            </p>
          ) : null}
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-6 pb-24 pt-12 sm:px-10">
      <section className="rounded-3xl border border-white/10 bg-white/3 p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2]">Admin</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white">
              User flow and promo control panel
            </h1>
            <p className="mt-3 max-w-3xl text-zinc-300">
              Track web traffic and manage promo codes that are redeemed inside the desktop app.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-white/6"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>

        {notice ? (
          <div className="mt-5 rounded-xl border border-emerald-300/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            {notice}
          </div>
        ) : null}

        {dashboardError ? (
          <div className="mt-5 rounded-xl border border-amber-300/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {dashboardError}
          </div>
        ) : null}
      </section>

      {dashboardLoading ? (
        <div className="mt-8 flex items-center gap-2 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading admin data...
        </div>
      ) : dashboard ? (
        <>
          <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article className="bento-card rounded-2xl p-5">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Promo codes</p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {dashboard.metrics.totalPromoCodes}
              </p>
            </article>

            <article className="bento-card rounded-2xl p-5">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Active codes</p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {dashboard.metrics.activePromoCodes}
              </p>
            </article>

            <article className="bento-card rounded-2xl p-5">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Total redemptions</p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {dashboard.metrics.totalRedemptions}
              </p>
            </article>

            <article className="bento-card rounded-2xl p-5">
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Redemptions (24h)
              </p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {dashboard.metrics.promoRedemptionsLast24h}
              </p>
            </article>

            <article className="bento-card rounded-2xl p-5">
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Unique sessions (24h)
              </p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {dashboard.metrics.uniqueSessionsLast24h}
              </p>
            </article>

            <article className="bento-card rounded-2xl p-5">
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Download clicks (24h)
              </p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {dashboard.metrics.downloadClicksLast24h}
              </p>
            </article>

            <article className="bento-card rounded-2xl p-5">
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Active analytics access
              </p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {dashboard.metrics.activeAnalyticsEntitlements}
              </p>
            </article>
          </section>

          <section className="mt-8 rounded-3xl border border-white/10 bg-white/3 p-6 sm:p-7">
            <h2 className="text-2xl font-semibold tracking-tight text-white">
              Create or update promo
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Re-using a code updates existing settings. Codes are uppercased automatically.
            </p>

            <form onSubmit={handlePromoSave} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm text-zinc-300">
                Promo code
                <input
                  name="code"
                  required
                  maxLength={64}
                  placeholder="EARLYACCESS2026"
                  value={promoForm.code}
                  onChange={(event) =>
                    setPromoForm((prev) => ({ ...prev, code: event.target.value }))
                  }
                  className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-zinc-300">
                Max redemptions (optional)
                <input
                  name="maxRedemptions"
                  type="number"
                  min={1}
                  placeholder="500"
                  value={promoForm.maxRedemptions}
                  onChange={(event) =>
                    setPromoForm((prev) => ({
                      ...prev,
                      maxRedemptions: event.target.value,
                    }))
                  }
                  className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-zinc-300 md:col-span-2">
                Description (optional)
                <input
                  name="description"
                  maxLength={240}
                  placeholder="Invite wave for April landing campaign"
                  value={promoForm.description}
                  onChange={(event) =>
                    setPromoForm((prev) => ({
                      ...prev,
                      description: event.target.value,
                    }))
                  }
                  className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-zinc-300">
                Assigned email (optional)
                <input
                  name="assignedEmail"
                  type="email"
                  placeholder="user@example.com"
                  value={promoForm.assignedEmail}
                  onChange={(event) =>
                    setPromoForm((prev) => ({
                      ...prev,
                      assignedEmail: event.target.value,
                    }))
                  }
                  className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-zinc-300">
                Assigned Supabase user ID (optional)
                <input
                  name="assignedUserId"
                  placeholder="00000000-0000-0000-0000-000000000000"
                  value={promoForm.assignedUserId}
                  onChange={(event) =>
                    setPromoForm((prev) => ({
                      ...prev,
                      assignedUserId: event.target.value,
                    }))
                  }
                  className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-zinc-300">
                Grant duration days (optional)
                <input
                  name="grantDurationDays"
                  type="number"
                  min={1}
                  placeholder="30"
                  value={promoForm.grantDurationDays}
                  onChange={(event) =>
                    setPromoForm((prev) => ({
                      ...prev,
                      grantDurationDays: event.target.value,
                    }))
                  }
                  className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-zinc-300">
                Grant expires at (optional)
                <input
                  name="grantExpiresAt"
                  type="datetime-local"
                  value={promoForm.grantExpiresAt}
                  onChange={(event) =>
                    setPromoForm((prev) => ({
                      ...prev,
                      grantExpiresAt: event.target.value,
                    }))
                  }
                  className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-zinc-300">
                Code expires at (optional)
                <input
                  name="expiresAt"
                  type="datetime-local"
                  value={promoForm.expiresAt}
                  onChange={(event) =>
                    setPromoForm((prev) => ({
                      ...prev,
                      expiresAt: event.target.value,
                    }))
                  }
                  className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
                />
              </label>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="rounded-xl border border-[#8fc6f2]/35 bg-[#1d3348] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#274665]"
                >
                  Save promo code
                </button>
              </div>
            </form>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold tracking-tight text-white">Promo codes</h2>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10 bg-white/3">
              <table className="min-w-full border-collapse">
                <thead className="bg-black/20 text-left text-xs uppercase tracking-wide text-zinc-400">
                  <tr>
                    <th className="px-3 py-3">Code</th>
                    <th className="px-3 py-3">Description</th>
                    <th className="px-3 py-3">Feature</th>
                    <th className="px-3 py-3">Assigned to</th>
                    <th className="px-3 py-3">Redeemed</th>
                    <th className="px-3 py-3">Max</th>
                    <th className="px-3 py-3">Grant</th>
                    <th className="px-3 py-3">Code expires</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.promoCodes.map((promo) => (
                    <PromoCodeTableRow
                      key={promo.id}
                      promo={promo}
                      onToggle={handlePromoToggle}
                      busy={toggleBusyId === promo.id}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-8 pb-10">
            <h2 className="text-2xl font-semibold tracking-tight text-white">Recent user flow</h2>
            <p className="mt-2 text-sm text-zinc-400">
              Latest page views, promo attempts, unlocks, and download redirects.
            </p>

            <div className="mt-4">
              <FlowEventsTable events={dashboard.recentEvents} />
            </div>
          </section>
        </>
      ) : null}
    </main>
  );
}
