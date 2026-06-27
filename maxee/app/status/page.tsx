import Link from "next/link";
import { Activity, CheckCircle2, Clock3 } from "lucide-react";

import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata } from "@/lib/seo";

const services = [
  { name: "Website", status: "Operational", detail: "Public pages and download route" },
  { name: "Downloads", status: "Operational", detail: "Windows installer redirect" },
  { name: "Auth", status: "Monitored", detail: "Supabase authentication" },
  { name: "Desktop API", status: "Monitored", detail: "Hosted backend endpoints" },
];

export const metadata = createPageMetadata({
  title: "System Status - maxee",
  description:
    "Current public launch checklist for the maxee website, downloads, authentication, and desktop backend.",
  path: "/status",
});

export default function StatusPage() {
  return (
    <main className="site-shell">
      <Navbar />

      <section className="site-container pb-24 pt-28">
        <Link
          href="/"
          className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950"
        >
          Back to home
        </Link>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
          <section>
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d7edf9] bg-[#eff8ff] text-[#1d8bd8]">
              <Activity className="h-6 w-6" />
            </div>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
              System status
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-8 text-neutral-600">
              Current public launch checklist for the maxee website, downloads,
              authentication, and desktop backend.
            </p>
          </section>

          <aside className="subtle-card p-6">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              <p className="font-semibold text-neutral-950">No open incidents</p>
            </div>
            <p className="mt-3 text-sm leading-6 text-neutral-600">
              This page is a launch status summary. For urgent issues, contact support.
            </p>
            <Link href="/support/contact-us" className="secondary-button mt-5 w-full">
              Contact support
            </Link>
          </aside>
        </div>

        <section className="subtle-card mt-10 overflow-hidden">
          <div className="border-b border-neutral-200 px-5 py-4 sm:px-6">
            <h2 className="text-lg font-semibold text-neutral-950">Service checklist</h2>
          </div>
          <div className="divide-y divide-neutral-200">
            {services.map((service) => (
              <div
                key={service.name}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div>
                  <p className="font-semibold text-neutral-950">{service.name}</p>
                  <p className="mt-1 text-sm text-neutral-500">{service.detail}</p>
                </div>
                <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  {service.status}
                </span>
              </div>
            ))}
          </div>
        </section>

        <p className="mt-5 flex items-center gap-2 text-sm text-neutral-500">
          <Clock3 className="h-4 w-4" />
          Status is updated as part of release verification.
        </p>
      </section>

      <SiteFooter />
    </main>
  );
}
