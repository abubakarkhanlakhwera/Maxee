import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";

const resourceLinks = [
  {
    href: "/resources/manifesto",
    title: "Manifesto",
    description: "Principles behind Maxee product direction and design.",
  },
  {
    href: "/resources/press",
    title: "Press",
    description: "Press materials and media contact guidance.",
  },
] as const;

export default function ResourcesIndexPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-20 pt-24 sm:px-10">
      <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
        Back to home
      </Link>

      <div className="mt-6 flex items-center gap-4">
        <span className="brand-logo-shell brand-logo-shell-lg">
          <Image src="/maxee-logo-icon.png" alt="maxee" width={40} height={40} className="brand-logo-img" />
        </span>
        <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">Resources</h1>
      </div>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-gray-300">
        Documentation and reference pages related to Maxee.
      </p>

      <section className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {resourceLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-2xl border border-white/10 bg-white/3 p-6 transition-colors hover:bg-white/6 flex items-start gap-4"
          >
            <span className="brand-logo-shell brand-logo-shell-sm">
              <Image src="/maxee-logo-icon.png" alt="icon" width={28} height={28} className="brand-logo-img" />
            </span>
            <div>
              <h2 className="text-xl font-semibold text-white">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-gray-300">{item.description}</p>
            </div>
          </Link>
        ))}
      </section>
    </main>
  );
}

export const metadata: Metadata = {
  title: "Resources — Maxee",
  description: "Resources from Maxee — press, manifesto, docs, and downloads.",
};