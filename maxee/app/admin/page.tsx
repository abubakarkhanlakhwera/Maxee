"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock3,
  Database,
  Download,
  ExternalLink,
  History,
  Inbox,
  KeyRound,
  LifeBuoy,
  Loader2,
  LockKeyhole,
  LogOut,
  Mail,
  MessageCircle,
  PackageCheck,
  Send,
  ShieldCheck,
  Ticket,
  UploadCloud,
  UserCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Session } from "@supabase/supabase-js";

import type {
  AdminDashboardData,
  AppReleaseRow,
  PromoCodeRow,
  PromoRedemptionRow,
  SupportRequestRow,
  SupportRequestStatus,
  UserFeatureEntitlementRow,
  UserFlowEventRow,
} from "@/lib/admin-data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type AdminResponse<T> = { data?: T; error?: string };
type MetricTone = "blue" | "emerald" | "amber" | "violet";

const panelClass =
  "border border-[#e4e7ec] bg-white shadow-[0_18px_60px_rgba(15,23,42,0.08)]";
const inputClass =
  "rounded-xl border border-[#d8dde5] bg-white px-3 py-2.5 text-sm text-[#111827] outline-none transition-colors placeholder:text-[#9aa3af] focus:border-[#8fc6f2] focus:ring-2 focus:ring-[#8fc6f2]/20";
const metricToneClass: Record<MetricTone, string> = {
  blue: "border-[#8fc6f2]/40 bg-[#eff8ff] text-[#1d8bd8]",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200 bg-amber-50 text-amber-700",
  violet: "border-violet-200 bg-violet-50 text-violet-700",
};
const publicSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

function isLocalOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch {
    return false;
  }
}

function getAdminRedirectUrl(): string {
  const browserOrigin = window.location.origin;
  const configuredOrigin = publicSiteUrl?.trim();
  const origin =
    !isLocalOrigin(browserOrigin) || !configuredOrigin ? browserOrigin : configuredOrigin;
  const normalizedOrigin = origin.startsWith("http") ? origin : `https://${origin}`;

  return new URL(
    "/admin",
    normalizedOrigin.endsWith("/") ? normalizedOrigin : `${normalizedOrigin}/`,
  ).toString();
}

function formatDate(value?: string | null): string {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toLocaleString();
}

function formatShortId(value?: string | null): string {
  if (!value) return "-";
  if (value.length <= 12) return value;
  return `${value.slice(0, 8)}...${value.slice(-4)}`;
}

function formatBytes(value?: number | null): string {
  if (!value) return "-";
  const mb = value / 1_000_000;
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
}

function StatusPill({
  active,
  activeLabel = "active",
  inactiveLabel = "disabled",
}: {
  active: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
        active
          ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border border-zinc-200 bg-zinc-50 text-zinc-600"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-emerald-300" : "bg-zinc-500"
        }`}
      />
      {active ? activeLabel : inactiveLabel}
    </span>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  tone,
  detail,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: MetricTone;
  detail?: string;
}) {
  return (
    <article className={`${panelClass} rounded-2xl p-5`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
            {label}
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950">
            {value.toLocaleString()}
          </p>
          {detail ? <p className="mt-2 text-xs text-zinc-500">{detail}</p> : null}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${metricToneClass[tone]}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </article>
  );
}

function SectionHeader({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <div className="flex items-center gap-2">
          {Icon ? (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#8fc6f2]/20 bg-[#8fc6f2]/10 text-[#8fc6f2]">
              <Icon className="h-4 w-4" />
            </div>
          ) : null}
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-950">{title}</h2>
        </div>
        {description ? (
          <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-400">{description}</p>
        ) : null}
      </div>
    </div>
  );
}

function EmptyState({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <div className={`${panelClass} rounded-2xl p-6`}>
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#8fc6f2]">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold text-neutral-950">{title}</p>
          <p className="mt-1 text-sm leading-6 text-zinc-400">{description}</p>
        </div>
      </div>
    </div>
  );
}

function scrubAuthHashFromUrl() {
  if (typeof window === "undefined") {
    return;
  }

  if (!window.location.hash.includes("access_token=")) {
    return;
  }

  window.history.replaceState(
    null,
    document.title,
    `${window.location.pathname}${window.location.search}`,
  );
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
    <tr className="border-b border-[#eef1f5] text-sm text-[#111827] transition-colors hover:bg-[#f8fafc]">
      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0f172a]">
        {promo.code}
      </td>
      <td className="px-4 py-3 text-[#4b5563]">{promo.description || "-"}</td>
      <td className="px-4 py-3 text-xs text-[#4b5563]">{promo.feature_key || "analytics"}</td>
      <td className="px-4 py-3 text-xs text-[#4b5563]">
        {promo.assigned_email || promo.assigned_user_id || "any signed-in user"}
      </td>
      <td className="px-4 py-3 font-semibold text-[#111827]">{promo.redemption_count}</td>
      <td className="px-4 py-3">{promo.max_redemptions ?? "unlimited"}</td>
      <td className="px-4 py-3 text-xs text-[#4b5563]">
        {promo.grant_duration_days
          ? `${promo.grant_duration_days} days`
          : promo.grant_expires_at
            ? formatDate(promo.grant_expires_at)
            : "no expiry"}
      </td>
      <td className="px-4 py-3 text-xs text-[#4b5563]">{formatDate(promo.expires_at)}</td>
      <td className="px-4 py-3">
        <StatusPill active={promo.is_active} />
      </td>
      <td className="px-4 py-3">
        <button
          type="button"
          onClick={() => onToggle(promo.id, !promo.is_active)}
          disabled={busy}
          className="rounded-lg border border-[#d8dde5] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] transition-colors hover:border-[#8fc6f2] hover:bg-[#eff8ff] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {promo.is_active ? "Disable" : "Enable"}
        </button>
      </td>
    </tr>
  );
}

function EntitlementsTable({ entitlements }: { entitlements: UserFeatureEntitlementRow[] }) {
  if (entitlements.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="No entitlements yet"
        description="Analytics access will appear here after a signed-in desktop user redeems an assigned code."
      />
    );
  }

  return (
    <div className={`${panelClass} overflow-x-auto rounded-2xl`}>
      <table className="min-w-full border-collapse">
        <thead className="bg-white/[0.04] text-left text-xs uppercase tracking-wide text-zinc-400">
          <tr>
            <th className="px-4 py-3">User</th>
            <th className="px-4 py-3">Feature</th>
            <th className="px-4 py-3">Source</th>
            <th className="px-4 py-3">Promo</th>
            <th className="px-4 py-3">Starts</th>
            <th className="px-4 py-3">Expires</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {entitlements.map((entitlement) => (
            <tr key={entitlement.id} className="border-b border-white/8 text-sm text-zinc-200 transition-colors hover:bg-white/[0.03]">
              <td className="px-4 py-3 font-mono text-xs text-zinc-300">
                {formatShortId(entitlement.user_id)}
              </td>
              <td className="px-4 py-3 text-xs text-zinc-300">{entitlement.feature_key}</td>
              <td className="px-4 py-3 text-xs text-zinc-300">{entitlement.source}</td>
              <td className="px-4 py-3 font-mono text-xs text-[#f8d9a4]">
                {formatShortId(entitlement.promo_code_id)}
              </td>
              <td className="px-4 py-3 text-xs text-zinc-300">
                {formatDate(entitlement.starts_at)}
              </td>
              <td className="px-4 py-3 text-xs text-zinc-300">
                {formatDate(entitlement.expires_at)}
              </td>
              <td className="px-4 py-3">
                <StatusPill active={entitlement.is_active} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RedemptionsTable({ redemptions }: { redemptions: PromoRedemptionRow[] }) {
  if (redemptions.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No redemptions yet"
        description="Successful desktop redemptions will be listed here with the assigned user and expiry window."
      />
    );
  }

  return (
    <div className={`${panelClass} overflow-x-auto rounded-2xl`}>
      <table className="min-w-full border-collapse">
        <thead className="bg-white/[0.04] text-left text-xs uppercase tracking-wide text-zinc-400">
          <tr>
            <th className="px-4 py-3">Redeemed</th>
            <th className="px-4 py-3">Code</th>
            <th className="px-4 py-3">User</th>
            <th className="px-4 py-3">Feature</th>
            <th className="px-4 py-3">Expires</th>
            <th className="px-4 py-3">Path</th>
          </tr>
        </thead>
        <tbody>
          {redemptions.map((redemption) => (
            <tr key={redemption.id} className="border-b border-white/8 text-sm text-zinc-200 transition-colors hover:bg-white/[0.03]">
              <td className="whitespace-nowrap px-4 py-3 text-zinc-300">
                {formatDate(redemption.redeemed_at)}
              </td>
              <td className="px-4 py-3 font-mono text-xs font-semibold text-[#f8d9a4]">
                {redemption.promo_code || formatShortId(redemption.promo_code_id)}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-zinc-300">
                {formatShortId(redemption.user_id)}
              </td>
              <td className="px-4 py-3 text-xs text-zinc-300">{redemption.feature_key}</td>
              <td className="px-4 py-3 text-xs text-zinc-300">
                {formatDate(redemption.expires_at)}
              </td>
              <td className="px-4 py-3 text-xs text-zinc-400">{redemption.path || "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FlowEventsTable({ events }: { events: UserFlowEventRow[] }) {
  if (events.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No flow events yet"
        description="Page views, download redirects, and redemption attempts will appear here as users move through the site."
      />
    );
  }

  return (
    <div className={`${panelClass} overflow-x-auto rounded-2xl`}>
      <table className="min-w-full border-collapse">
        <thead className="bg-white/[0.04] text-left text-xs uppercase tracking-wide text-zinc-400">
          <tr>
            <th className="px-4 py-3">Time</th>
            <th className="px-4 py-3">Event</th>
            <th className="px-4 py-3">Path</th>
            <th className="px-4 py-3">Session</th>
            <th className="px-4 py-3">Promo</th>
            <th className="px-4 py-3">Metadata</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.id} className="border-b border-white/8 text-sm text-zinc-200 transition-colors hover:bg-white/[0.03]">
              <td className="whitespace-nowrap px-4 py-3 text-zinc-300">
                {new Date(event.created_at).toLocaleString()}
              </td>
              <td className="px-4 py-3 font-mono text-xs font-semibold text-[#8fc6f2]">
                {event.event_name || "unknown"}
              </td>
              <td className="px-4 py-3 text-zinc-300">{event.path || "-"}</td>
              <td className="px-4 py-3 font-mono text-xs text-zinc-400">
                {event.flow_session_id || "-"}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-[#f8d9a4]">
                {event.promo_code || "-"}
              </td>
              <td className="max-w-[360px] px-4 py-3 font-mono text-xs text-zinc-400">
                {JSON.stringify(event.metadata || {})}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SupportRequestsTable({
  requests,
  replies,
  busyId,
  onReplyChange,
  onUpdate,
}: {
  requests: SupportRequestRow[];
  replies: Record<number, string>;
  busyId: number | null;
  onReplyChange: (requestId: number, value: string) => void;
  onUpdate: (
    requestId: number,
    status: SupportRequestStatus,
    adminReply?: string | null,
  ) => void;
}) {
  if (requests.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="No support requests yet"
        description="Public contact form submissions from /support/contact-us will appear here."
      />
    );
  }

  return (
    <div className="grid gap-4">
      {requests.map((request) => {
        const reply = replies[request.id] ?? request.admin_reply ?? "";
        const mailtoHref = `mailto:${encodeURIComponent(request.requester_email)}?subject=${encodeURIComponent(
          `Re: ${request.subject}`,
        )}&body=${encodeURIComponent(reply || "\n\n---\nOriginal request:\n" + request.message)}`;

        return (
          <article key={request.id} className={`${panelClass} rounded-2xl p-5`}>
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#8fc6f2]/25 bg-[#8fc6f2]/10 px-2.5 py-1 text-xs font-semibold text-[#8fc6f2]">
                    {request.category}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-zinc-300">
                    {request.status.replace("_", " ")}
                  </span>
                  <span className="text-xs text-zinc-500">{formatDate(request.created_at)}</span>
                </div>
                <h3 className="mt-3 text-lg font-semibold text-white">{request.subject}</h3>
                <p className="mt-1 text-sm text-zinc-400">
                  {request.requester_name} - {request.requester_email}
                </p>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                  {request.message}
                </p>
              </div>

              <div className="w-full shrink-0 xl:w-[360px]">
                <label className="flex flex-col gap-2 text-sm text-zinc-300">
                  Status
                  <select
                    value={request.status}
                    onChange={(event) =>
                      onUpdate(
                        request.id,
                        event.target.value as SupportRequestStatus,
                        reply,
                      )
                    }
                    disabled={busyId === request.id}
                    className={inputClass}
                  >
                    <option value="new">New</option>
                    <option value="in_progress">In progress</option>
                    <option value="waiting">Waiting</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </label>

                <label className="mt-3 flex flex-col gap-2 text-sm text-zinc-300">
                  Reply note
                  <textarea
                    value={reply}
                    onChange={(event) => onReplyChange(request.id, event.target.value)}
                    className={`${inputClass} min-h-28`}
                    placeholder="Write reply notes or paste your reply here."
                    maxLength={4000}
                  />
                </label>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdate(request.id, "waiting", reply)}
                    disabled={busyId === request.id}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#8fc6f2]/30 bg-[#8fc6f2]/10 px-4 py-2 text-sm font-semibold text-[#d8efff] transition-colors hover:bg-[#8fc6f2]/15 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {busyId === request.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Save reply
                  </button>
                  <a
                    href={mailtoHref}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-4 py-2 text-sm font-semibold text-zinc-100 transition-colors hover:bg-white/[0.07]"
                  >
                    <Mail className="h-4 w-4" />
                    Email user
                  </a>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function AppReleasesTable({ releases }: { releases: AppReleaseRow[] }) {
  if (releases.length === 0) {
    return (
      <EmptyState
        icon={PackageCheck}
        title="No releases configured"
        description="Paste your Google Drive MSI link above to make /api/download point to the current installer."
      />
    );
  }

  return (
    <div className={`${panelClass} overflow-x-auto rounded-2xl`}>
      <table className="min-w-full border-collapse">
        <thead className="bg-white/[0.04] text-left text-xs uppercase tracking-wide text-zinc-400">
          <tr>
            <th className="px-4 py-3">Version</th>
            <th className="px-4 py-3">MSI</th>
            <th className="px-4 py-3">Channel</th>
            <th className="px-4 py-3">Size</th>
            <th className="px-4 py-3">Published</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Link</th>
          </tr>
        </thead>
        <tbody>
          {releases.map((release) => (
            <tr
              key={release.id}
              className="border-b border-white/8 text-sm text-zinc-200 transition-colors hover:bg-white/[0.03]"
            >
              <td className="px-4 py-3 font-semibold text-white">
                {release.version}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-zinc-300">
                {release.file_name}
              </td>
              <td className="px-4 py-3 text-xs text-zinc-300">{release.channel}</td>
              <td className="px-4 py-3 text-xs text-zinc-300">
                {formatBytes(release.file_size_bytes)}
              </td>
              <td className="px-4 py-3 text-xs text-zinc-300">
                {formatDate(release.published_at)}
              </td>
              <td className="px-4 py-3">
                <StatusPill
                  active={release.is_active}
                  activeLabel="download active"
                  inactiveLabel="inactive"
                />
              </td>
              <td className="px-4 py-3">
                <a
                  href={release.file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8fc6f2] hover:text-[#4aa3f5]"
                >
                  Open
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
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
  const [supportBusyId, setSupportBusyId] = useState<number | null>(null);
  const [supportReplies, setSupportReplies] = useState<Record<number, string>>({});
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [promoBusy, setPromoBusy] = useState(false);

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
  const [releaseForm, setReleaseForm] = useState({
    version: "v0.1.0",
    fileName: "maxee_0.1.0_x64_en-US.msi",
    fileUrl: "",
    fileSizeMb: "",
    checksumSha256: "",
    releaseNotes: "",
    channel: "stable",
    isActive: true,
  });

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      scrubAuthHashFromUrl();
      setAuthLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession) {
        scrubAuthHashFromUrl();
      }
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
        redirectTo: getAdminRedirectUrl(),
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

  const handleReleaseSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session?.access_token) return;

    const fileSizeBytes = releaseForm.fileSizeMb
      ? Number.parseFloat(releaseForm.fileSizeMb) * 1_000_000
      : null;

    setReleaseBusy(true);
    setNotice("");
    setDashboardError("");

    const response = await fetch("/api/admin/releases", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        version: releaseForm.version,
        fileName: releaseForm.fileName,
        fileUrl: releaseForm.fileUrl,
        fileSizeBytes: Number.isFinite(fileSizeBytes) ? fileSizeBytes : null,
        checksumSha256: releaseForm.checksumSha256 || null,
        releaseNotes: releaseForm.releaseNotes || null,
        channel: releaseForm.channel,
        isActive: releaseForm.isActive,
      }),
    });

    const payload = (await response.json()) as AdminResponse<unknown>;
    if (!response.ok) {
      setDashboardError(payload.error || "Failed to save release.");
      setReleaseBusy(false);
      return;
    }

    setReleaseForm((prev) => ({
      ...prev,
      fileUrl: "",
      checksumSha256: "",
      releaseNotes: "",
      isActive: true,
    }));
    setNotice("Release saved. /api/download now uses the active stable release.");
    setReleaseBusy(false);
    await fetchDashboard(session.access_token);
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
    setPromoBusy(true);

    try {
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
    } finally {
      setPromoBusy(false);
    }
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

  const handleSupportReplyChange = (requestId: number, value: string) => {
    setSupportReplies((prev) => ({ ...prev, [requestId]: value }));
  };

  const handleSupportUpdate = async (
    requestId: number,
    status: SupportRequestStatus,
    adminReply?: string | null,
  ) => {
    if (!session?.access_token) return;
    setSupportBusyId(requestId);
    setNotice("");
    setDashboardError("");

    const response = await fetch(`/api/admin/support/${requestId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ status, adminReply: adminReply ?? "" }),
    });

    const payload = (await response.json()) as AdminResponse<unknown>;
    if (!response.ok) {
      setDashboardError(payload.error || "Failed to update support request.");
      setSupportBusyId(null);
      return;
    }

    setNotice("Support request updated.");
    setSupportBusyId(null);
    await fetchDashboard(session.access_token);
  };

  if (supabaseError) {
    return (
      <main className="admin-light min-h-screen w-full">
        <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-24 sm:px-10">
        <Link href="/" className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950">
          Back to home
        </Link>
        <section className={`${panelClass} mt-8 rounded-3xl p-6 sm:p-10`}>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2]">Admin</p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white">Admin setup missing</h1>
          <p className="mt-3 max-w-2xl text-sm text-zinc-300">
            {supabaseError}
          </p>
        </section>
        </div>
      </main>
    );
  }

  if (authLoading) {
    return (
      <main className="admin-light flex min-h-screen w-full items-center justify-center px-4 pb-24 pt-24 sm:px-10">
        <div className={`${panelClass} flex items-center gap-3 rounded-2xl px-5 py-4 text-sm text-zinc-300`}>
          <Loader2 className="h-4 w-4 animate-spin text-[#8fc6f2]" />
          Loading admin session
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="admin-light min-h-screen w-full">
        <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-24 sm:px-10">
        <Link href="/" className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950">
          Back to home
        </Link>

        <section className={`${panelClass} mt-8 overflow-hidden rounded-3xl`}>
          <div className="border-b border-white/10 bg-white/[0.03] px-6 py-6 sm:px-10">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#8fc6f2]/25 bg-[#8fc6f2]/10 text-[#8fc6f2]">
                <LockKeyhole className="h-5 w-5" />
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2]">
                  Admin
                </p>
                <h1 className="mt-1 text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                  Sign in to admin
                </h1>
              </div>
            </div>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-zinc-300">
              Admin access is restricted to abubakarkhanlakhwara@gmail.com.
            </p>
          </div>

          <form onSubmit={handleEmailSignIn} className="flex flex-col gap-4 px-6 py-6 sm:px-10 sm:py-8">
            <div className="flex flex-col gap-2">
              <label htmlFor="email" className="text-sm text-zinc-300">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={`w-full ${inputClass}`}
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
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={`w-full ${inputClass}`}
                placeholder="Enter your password"
                required
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#8fc6f2]/40 bg-[#223a52] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_28px_rgba(143,198,242,0.12)] transition-colors hover:bg-[#2b4a67] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Sign in
              </button>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#d8dde5] bg-white px-5 py-2.5 text-sm font-semibold text-[#111827] shadow-sm transition-colors hover:bg-[#f7f8fa] disabled:cursor-not-allowed disabled:opacity-70"
              >
                <KeyRound className="h-4 w-4" />
                Sign in with Google
              </button>
            </div>
            {authError ? (
              <p className="rounded-xl border border-amber-300/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-100" role="status">
                {authError}
              </p>
            ) : null}
          </form>
        </section>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-light min-h-screen w-full overflow-x-hidden">
      <div className="mx-auto w-full max-w-7xl px-4 pb-24 pt-8 sm:px-10">

      <section className={`${panelClass} overflow-hidden rounded-3xl`}>
        <div className="border-b border-white/10 bg-white/[0.03] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#8fc6f2]">
              <ShieldCheck className="h-4 w-4" />
              Admin control plane
            </div>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Analytics access admin
            </h1>
            <p className="mt-3 max-w-3xl text-zinc-300">
              Create user-bound analytics codes, monitor desktop redemptions, and verify
              active entitlements from Supabase.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/support/contact-us"
              className="inline-flex items-center gap-2 rounded-xl border border-[#8fc6f2]/30 bg-[#8fc6f2]/10 px-4 py-2 text-sm font-semibold text-[#d8efff] transition-colors hover:bg-[#8fc6f2]/15"
            >
              <LifeBuoy className="h-4 w-4" />
              Contact support
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-4 py-2 text-sm font-semibold text-zinc-100 transition-colors hover:bg-white/[0.07]"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
        </div>

        {notice ? (
          <div className="mx-6 mt-5 rounded-xl border border-emerald-300/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 sm:mx-8">
            {notice}
          </div>
        ) : null}

        {dashboardError ? (
          <div className="mx-6 mt-5 rounded-xl border border-amber-300/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 sm:mx-8">
            {dashboardError}
          </div>
        ) : null}

        <div className="mx-6 mt-5 rounded-2xl border border-white/10 bg-white/[0.025] px-4 py-4 text-sm text-zinc-300 sm:mx-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#8fc6f2]/25 bg-[#8fc6f2]/10 text-[#8fc6f2]">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold text-white">Admin support and launch help</p>
                <p className="mt-1 text-zinc-400">
                  Use this for Microsoft Store certification, entitlement issues, or urgent
                  production support.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="mailto:abubakarkhanlakhwara@gmail.com?subject=maxee%20admin%20support"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-4 py-2 font-semibold text-zinc-100 transition-colors hover:bg-white/[0.07]"
              >
                <Mail className="h-4 w-4" />
                Email
              </a>
              <Link
                href="/support/contact-us"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#8fc6f2]/30 bg-[#8fc6f2]/10 px-4 py-2 font-semibold text-[#d8efff] transition-colors hover:bg-[#8fc6f2]/15"
              >
                <LifeBuoy className="h-4 w-4" />
                Open support
              </Link>
            </div>
          </div>
        </div>
      </section>

      {dashboardLoading ? (
        <div className="mt-8 flex items-center gap-2 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading admin data...
        </div>
      ) : dashboard ? (
        <>
          <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label="Promo codes" value={dashboard.metrics.totalPromoCodes} icon={Ticket} tone="blue" detail="All generated analytics codes" />
            <MetricCard label="Active codes" value={dashboard.metrics.activePromoCodes} icon={CheckCircle2} tone="emerald" detail="Currently redeemable" />
            <MetricCard label="Assigned codes" value={dashboard.metrics.assignedPromoCodes} icon={UserCheck} tone="violet" detail="Bound to user or email" />
            <MetricCard label="Total redemptions" value={dashboard.metrics.totalRedemptions} icon={History} tone="amber" detail="Lifetime unlock attempts" />
            <MetricCard label="Redemptions 24h" value={dashboard.metrics.promoRedemptionsLast24h} icon={Clock3} tone="blue" detail="Recent unlock activity" />
            <MetricCard label="Sessions 24h" value={dashboard.metrics.uniqueSessionsLast24h} icon={Activity} tone="violet" detail="Unique tracked web sessions" />
            <MetricCard label="Downloads 24h" value={dashboard.metrics.downloadClicksLast24h} icon={Download} tone="amber" detail="Installer redirect clicks" />
            <MetricCard label="Open support" value={dashboard.metrics.openSupportRequests} icon={MessageCircle} tone="amber" detail="Unresolved contact requests" />
            <MetricCard label="Support 24h" value={dashboard.metrics.supportRequestsLast24h} icon={Inbox} tone="blue" detail="New public contact forms" />
            <MetricCard label="Active entitlements" value={dashboard.metrics.activeAnalyticsEntitlements} icon={ShieldCheck} tone="emerald" detail="Users with analytics access" />
            <MetricCard label="Total entitlements" value={dashboard.metrics.totalAnalyticsEntitlements} icon={Database} tone="blue" detail="All analytics grants" />
            <MetricCard label="Releases" value={dashboard.metrics.totalReleases} icon={PackageCheck} tone="violet" detail={dashboard.activeRelease ? `Active ${dashboard.activeRelease.version}` : "No live release set"} />
          </section>

          <section className="mt-8">
            <SectionHeader
              icon={MessageCircle}
              title="Support inbox"
              description="Manage public contact requests submitted from maxee.app/support/contact-us."
            />
            <div className="mt-4">
              <SupportRequestsTable
                requests={dashboard.supportRequests}
                replies={supportReplies}
                busyId={supportBusyId}
                onReplyChange={handleSupportReplyChange}
                onUpdate={handleSupportUpdate}
              />
            </div>
          </section>

          <section className={`${panelClass} mt-8 rounded-3xl p-6 sm:p-7`}>
            <SectionHeader
              icon={UploadCloud}
              title="Windows release management"
              description="Paste a versioned direct HTTPS MSI link. The public download CTA redirects to the active stable release."
            />

            <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_360px]">
              <form onSubmit={handleReleaseSave} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm text-zinc-300">
                  Version
                  <input
                    required
                    placeholder="v0.1.0"
                    value={releaseForm.version}
                    onChange={(event) =>
                      setReleaseForm((prev) => ({
                        ...prev,
                        version: event.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>

                <label className="flex flex-col gap-2 text-sm text-zinc-300">
                  MSI filename
                  <input
                    required
                    placeholder="maxee_0.1.0_x64_en-US.msi"
                    value={releaseForm.fileName}
                    onChange={(event) =>
                      setReleaseForm((prev) => ({
                        ...prev,
                        fileName: event.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>

                <label className="flex flex-col gap-2 text-sm text-zinc-300 md:col-span-2">
                  Versioned direct HTTPS MSI link
                  <input
                    required
                    type="url"
                    placeholder="https://www.maxee.app/downloads/v0.1.0/maxee_0.1.0_x64_en-US.msi"
                    value={releaseForm.fileUrl}
                    onChange={(event) =>
                      setReleaseForm((prev) => ({
                        ...prev,
                        fileUrl: event.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>

                <label className="flex flex-col gap-2 text-sm text-zinc-300">
                  File size MB (optional)
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    placeholder="9.1"
                    value={releaseForm.fileSizeMb}
                    onChange={(event) =>
                      setReleaseForm((prev) => ({
                        ...prev,
                        fileSizeMb: event.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>

                <label className="flex flex-col gap-2 text-sm text-zinc-300">
                  Channel
                  <select
                    value={releaseForm.channel}
                    onChange={(event) =>
                      setReleaseForm((prev) => ({
                        ...prev,
                        channel: event.target.value,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="stable">Stable</option>
                    <option value="beta">Beta</option>
                    <option value="alpha">Alpha</option>
                  </select>
                </label>

                <label className="flex flex-col gap-2 text-sm text-zinc-300 md:col-span-2">
                  SHA-256 checksum (optional)
                  <input
                    placeholder="64-character checksum"
                    value={releaseForm.checksumSha256}
                    onChange={(event) =>
                      setReleaseForm((prev) => ({
                        ...prev,
                        checksumSha256: event.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>

                <label className="flex flex-col gap-2 text-sm text-zinc-300 md:col-span-2">
                  Release notes (optional)
                  <textarea
                    placeholder="What changed in this MSI?"
                    value={releaseForm.releaseNotes}
                    onChange={(event) =>
                      setReleaseForm((prev) => ({
                        ...prev,
                        releaseNotes: event.target.value,
                      }))
                    }
                    className={`${inputClass} min-h-24`}
                  />
                </label>

                <label className="flex items-center gap-3 text-sm font-semibold text-zinc-300">
                  <input
                    type="checkbox"
                    checked={releaseForm.isActive}
                    onChange={(event) =>
                      setReleaseForm((prev) => ({
                        ...prev,
                        isActive: event.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#111827]"
                  />
                  Make active download
                </label>

                <div className="flex items-end md:justify-end">
                  <button
                    type="submit"
                    disabled={releaseBusy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#8fc6f2]/40 bg-[#223a52] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_28px_rgba(143,198,242,0.12)] transition-colors hover:bg-[#2b4a67] disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
                  >
                    {releaseBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Save release
                  </button>
                </div>
              </form>

              <aside className="rounded-2xl border border-[#e4e7ec] bg-[#f8fafc] p-5 text-sm text-neutral-600">
                <p className="font-semibold text-neutral-950">Strict naming convention</p>
                <p className="mt-2 leading-6">
                  Version must be vMAJOR.MINOR.PATCH. MSI filename must be
                  maxee_MAJOR.MINOR.PATCH_x64_en-US.msi. Public installers should
                  use a versioned maxee.app URL, not a file-sharing page.
                </p>
                <div className="mt-4 rounded-xl border border-[#e4e7ec] bg-white p-3 font-mono text-xs text-neutral-700">
                  v0.1.0<br />
                  maxee_0.1.0_x64_en-US.msi<br />
                  /downloads/v0.1.0/maxee_0.1.0_x64_en-US.msi
                </div>
                {dashboard.activeRelease ? (
                  <div className="mt-5">
                    <p className="font-semibold text-neutral-950">Active release</p>
                    <p className="mt-2 text-sm text-neutral-600">
                      {dashboard.activeRelease.version} · {dashboard.activeRelease.file_name}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {formatBytes(dashboard.activeRelease.file_size_bytes)} ·{" "}
                      {formatDate(dashboard.activeRelease.published_at)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-5 text-sm text-amber-700">
                    No active Supabase release is set. The site uses the bundled fallback.
                  </p>
                )}
              </aside>
            </div>

            <div className="mt-6">
              <AppReleasesTable releases={dashboard.appReleases} />
            </div>
          </section>

          <section className={`${panelClass} mt-8 rounded-3xl p-6 sm:p-7`}>
            <SectionHeader
              icon={KeyRound}
              title="Create analytics access code"
              description="Create a general code for any signed-in user, or bind it to one email or Supabase user ID."
            />

            <form onSubmit={handlePromoSave} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm text-[#374151]">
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
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-[#374151]">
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
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-[#374151] md:col-span-2">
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
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-[#374151]">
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
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-[#374151]">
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
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-[#374151]">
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
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-[#374151]">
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
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-2 text-sm text-[#374151]">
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
                  className={inputClass}
                />
              </label>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={promoBusy}
                  className="inline-flex w-full items-center justify-center rounded-xl border border-[#8fc6f2]/40 bg-[#223a52] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_28px_rgba(143,198,242,0.12)] transition-colors hover:bg-[#2b4a67] sm:w-auto"
                >
                  {promoBusy ? "Saving code..." : "Save promo code"}
                </button>
              </div>
            </form>
          </section>

          <section className="mt-8">
            <SectionHeader
              icon={Ticket}
              title="Promo codes"
              description="Manage redeemable analytics codes. Disabling a code also disables analytics entitlements granted by that code."
            />
            {dashboard.promoCodes.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon={Ticket}
                  title="No analytics access codes yet"
                  description="Create a general code for any signed-in user, or bind one to a specific Supabase user ID or email."
                />
              </div>
            ) : (
              <div className={`${panelClass} mt-4 overflow-x-auto rounded-2xl`}>
                <table className="min-w-full border-collapse">
                  <thead className="bg-[#f8fafc] text-left text-xs uppercase tracking-wide text-[#667085]">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Feature</th>
                      <th className="px-4 py-3">Assigned to</th>
                      <th className="px-4 py-3">Redeemed</th>
                      <th className="px-4 py-3">Max</th>
                      <th className="px-4 py-3">Grant</th>
                      <th className="px-4 py-3">Code expires</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Action</th>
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
            )}
          </section>

          <section className="mt-8 grid grid-cols-1 gap-8 xl:grid-cols-2">
            <div>
              <SectionHeader
                icon={ShieldCheck}
                title="Entitlement ledger"
                description="Supabase user_feature_entitlements rows that control locked analytics."
              />
              <div className="mt-4">
                <EntitlementsTable entitlements={dashboard.entitlements} />
              </div>
            </div>

            <div>
              <SectionHeader
                icon={History}
                title="Redemption history"
                description="Desktop redemption records from promo_redemptions."
              />
              <div className="mt-4">
                <RedemptionsTable redemptions={dashboard.promoRedemptions} />
              </div>
            </div>
          </section>

          <section className="mt-8 pb-10">
            <SectionHeader
              icon={BarChart3}
              title="Recent user flow"
              description="Latest page views, promo attempts, unlocks, and download redirects."
            />

            <div className="mt-4">
              <FlowEventsTable events={dashboard.recentEvents} />
            </div>
          </section>
        </>
      ) : null}
      </div>
    </main>
  );
}
