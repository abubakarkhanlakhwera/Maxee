import Link from "next/link";

const supportLinks = [
  {
    href: "/support/help-center",
    title: "Help Center",
    description: "Setup guides, troubleshooting, and usage best practices.",
  },
  {
    href: "/support/contact-us",
    title: "Contact Us",
    description: "Live support request, security reports, and Store certification help.",
  },
] as const;

export default function SupportIndexPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-20 pt-24 sm:px-10">
      <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
        Back to home
      </Link>

      <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-5xl">Support</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-gray-300">
        Find help resources, live support request links, and launch/testing contact options
        for Maxee.
      </p>

      <section className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {supportLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-2xl border border-white/10 bg-white/3 p-6 transition-colors hover:bg-white/6"
          >
            <h2 className="text-xl font-semibold text-white">{item.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-300">{item.description}</p>
          </Link>
        ))}
      </section>
    </main>
  );
}
