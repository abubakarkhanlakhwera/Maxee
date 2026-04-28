import { notFound } from "next/navigation";

import { isAdminAccessValid } from "@/lib/admin-auth";
import {
  getAdminDashboardData,
  type PromoCodeRow,
  type UserFlowEventRow,
} from "@/lib/admin-data";

import { savePromoCodeAction, togglePromoCodeAction } from "./actions";

type SearchParamValue = string | string[] | undefined;

type AdminPageProps = {
  params: Promise<{ access: string }>;
  searchParams?: Promise<Record<string, SearchParamValue>>;
};

function getFirstSearchParam(value: SearchParamValue): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value ?? null;
}

function toLocalDateTimeInputValue(isoDate: string | null): string {
  if (!isoDate) {
    return "";
  }

  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  const pad = (value: number) => value.toString().padStart(2, "0");
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(
    parsed.getDate(),
  )}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

function PromoCodeTableRow({
  promo,
  access,
}: {
  promo: PromoCodeRow;
  access: string;
}) {
  return (
    <tr className="border-b border-white/8 text-sm text-zinc-200">
      <td className="px-3 py-3 font-mono text-xs text-[#f8d9a4]">{promo.code}</td>
      <td className="px-3 py-3 text-zinc-300">{promo.description || "-"}</td>
      <td className="px-3 py-3">{promo.redemption_count}</td>
      <td className="px-3 py-3">{promo.max_redemptions ?? "unlimited"}</td>
      <td className="px-3 py-3">
        {promo.expires_at ? new Date(promo.expires_at).toLocaleString() : "none"}
      </td>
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
        <form action={togglePromoCodeAction} className="inline-flex">
          <input type="hidden" name="access" value={access} />
          <input type="hidden" name="promoId" value={promo.id} />
          <input
            type="hidden"
            name="nextActive"
            value={promo.is_active ? "false" : "true"}
          />
          <button
            type="submit"
            className="rounded-lg border border-white/15 px-2 py-1 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/6"
          >
            {promo.is_active ? "Disable" : "Enable"}
          </button>
        </form>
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

export default async function AdminPage({ params, searchParams }: AdminPageProps) {
  const { access } = await params;

  if (!isAdminAccessValid(access)) {
    notFound();
  }

  const [dashboardData, resolvedSearchParams] = await Promise.all([
    getAdminDashboardData(),
    searchParams ? searchParams : Promise.resolve({}),
  ]);

  const typedSearchParams = resolvedSearchParams as Record<
    string,
    SearchParamValue
  >;
  const notice = getFirstSearchParam(typedSearchParams.notice);
  const error = getFirstSearchParam(typedSearchParams.error);

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-6 pb-24 pt-12 sm:px-10">
      <section className="rounded-3xl border border-white/10 bg-white/3 p-8">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2]">Admin</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white">
          User flow and promo control panel
        </h1>
        <p className="mt-3 max-w-3xl text-zinc-300">
          Track web traffic and manage promo codes that are redeemed inside the desktop
          app.
        </p>

        {notice ? (
          <div className="mt-5 rounded-xl border border-emerald-300/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            {notice === "promo_saved"
              ? "Promo code saved successfully."
              : "Promo code status updated."}
          </div>
        ) : null}

        {error ? (
          <div className="mt-5 rounded-xl border border-amber-300/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {error}
          </div>
        ) : null}
      </section>

      <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="bento-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wide text-zinc-500">Promo codes</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {dashboardData.metrics.totalPromoCodes}
          </p>
        </article>

        <article className="bento-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wide text-zinc-500">Active codes</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {dashboardData.metrics.activePromoCodes}
          </p>
        </article>

        <article className="bento-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wide text-zinc-500">Total redemptions</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {dashboardData.metrics.totalRedemptions}
          </p>
        </article>

        <article className="bento-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wide text-zinc-500">
            Redemptions (24h)
          </p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {dashboardData.metrics.promoRedemptionsLast24h}
          </p>
        </article>

        <article className="bento-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wide text-zinc-500">
            Unique sessions (24h)
          </p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {dashboardData.metrics.uniqueSessionsLast24h}
          </p>
        </article>

        <article className="bento-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wide text-zinc-500">
            Download clicks (24h)
          </p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {dashboardData.metrics.downloadClicksLast24h}
          </p>
        </article>
      </section>

      <section className="mt-8 rounded-3xl border border-white/10 bg-white/3 p-6 sm:p-7">
        <h2 className="text-2xl font-semibold tracking-tight text-white">Create or update promo</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Re-using a code updates existing settings. Codes are uppercased automatically.
        </p>

        <form action={savePromoCodeAction} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <input type="hidden" name="access" value={access} />

          <label className="flex flex-col gap-2 text-sm text-zinc-300">
            Promo code
            <input
              name="code"
              required
              maxLength={64}
              placeholder="EARLYACCESS2026"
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
              className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
            />
          </label>

          <label className="flex flex-col gap-2 text-sm text-zinc-300 md:col-span-2">
            Description (optional)
            <input
              name="description"
              maxLength={240}
              placeholder="Invite wave for April landing campaign"
              className="rounded-xl border border-white/15 bg-[#050a11] px-3 py-2.5 text-white outline-none transition-colors focus:border-[#8fc6f2]/55"
            />
          </label>

          <label className="flex flex-col gap-2 text-sm text-zinc-300">
            Expires at (optional)
            <input
              name="expiresAt"
              type="datetime-local"
              defaultValue={toLocalDateTimeInputValue(null)}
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
                <th className="px-3 py-3">Redeemed</th>
                <th className="px-3 py-3">Max</th>
                <th className="px-3 py-3">Expires</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {dashboardData.promoCodes.map((promo) => (
                <PromoCodeTableRow key={promo.id} promo={promo} access={access} />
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
          <FlowEventsTable events={dashboardData.recentEvents} />
        </div>
      </section>
    </main>
  );
}
