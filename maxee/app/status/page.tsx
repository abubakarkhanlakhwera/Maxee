import Link from "next/link";

const services = [
  { name: "Website", status: "Operational" },
  { name: "Downloads", status: "Operational" },
  { name: "Auth", status: "Monitored" },
  { name: "Desktop API", status: "Monitored" },
];

export default function StatusPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-6 pb-20 pt-24 sm:px-10">
      <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
        Back to home
      </Link>

      <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
        System Status
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-gray-300">
        Current public launch checklist for the maxee website and desktop app.
      </p>

      <section className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-white">Service Checklist</h2>
        <ul className="mt-4 space-y-3 text-gray-300">
          {services.map((service) => (
            <li key={service.name} className="flex items-center justify-between rounded-lg border border-white/10 bg-black/20 px-4 py-3">
              <span>{service.name}</span>
              <span className="inline-flex items-center gap-2 text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                {service.status}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
