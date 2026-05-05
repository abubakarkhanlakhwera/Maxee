import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  Clock3,
  ExternalLink,
  LifeBuoy,
  Mail,
  MessageCircle,
  ShieldAlert,
} from "lucide-react";

import { ContactSupportForm } from "@/app/support/ContactSupportForm";

const SUPPORT_EMAIL = "abubakarkhanlakhwara@gmail.com";

const SUPPORT_PAGES = {
  "help-center": {
    title: "Help Center",
    description:
      "Find setup guides, troubleshooting steps, and best practices for running Maxee efficiently.",
    points: [
      "Installation and first-run setup for desktop environments.",
      "Model provider configuration and API key troubleshooting.",
      "Sync, capture, and privacy settings explained clearly.",
    ],
  },
  "contact-us": {
    title: "Contact Us",
    description:
      "Get help with installation, sign-in, entitlement codes, downloads, and release testing.",
    points: [
      `Support email: ${SUPPORT_EMAIL}`,
      "Live support request: use the priority support link below.",
      "Security reports: include SECURITY in the email subject.",
    ],
  },
} as const;

type SupportSlug = keyof typeof SUPPORT_PAGES;

const contactOptions = [
  {
    title: "Live Support",
    description: "Use this for install issues, login failures, locked analytics access, or Store testing.",
    href: `mailto:${SUPPORT_EMAIL}?subject=Maxee%20Live%20Support%20Request&body=Issue%3A%0A%0ADevice%20and%20Windows%20version%3A%0A%0AMaxee%20version%3A%0A%0ASteps%20to%20reproduce%3A%0A`,
    label: "Start live support request",
    icon: MessageCircle,
    tone: "blue",
  },
  {
    title: "General Support",
    description: "Product questions, account help, downloads, and normal troubleshooting.",
    href: `mailto:${SUPPORT_EMAIL}?subject=Maxee%20Support%20Request`,
    label: SUPPORT_EMAIL,
    icon: Mail,
    tone: "zinc",
  },
  {
    title: "Security Reports",
    description: "Report vulnerabilities, exposed tokens, auth issues, or data-access concerns.",
    href: `mailto:${SUPPORT_EMAIL}?subject=SECURITY%3A%20Maxee%20Report`,
    label: "Report security issue",
    icon: ShieldAlert,
    tone: "amber",
  },
] as const;

const supportChecklist = [
  "Your operating system and Windows version",
  "Maxee app version and where you downloaded it from",
  "Screenshots or exact error text",
  "Steps to reproduce the issue",
  "The email address used to sign in, if the issue is account-related",
] as const;

export function generateStaticParams() {
  return Object.keys(SUPPORT_PAGES).map((slug) => ({ slug }));
}

export default async function SupportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = SUPPORT_PAGES[slug as SupportSlug];

  if (!page) {
    notFound();
  }

  if (slug === "contact-us") {
    return (
      <main className="mx-auto min-h-screen w-full max-w-6xl px-6 pb-20 pt-24 sm:px-10">
        <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
          Back to home
        </Link>

        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
          <section>
            <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#8fc6f2]">
              Support
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
              Contact Maxee
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-gray-300">
              Get help with installation, Google sign-in, entitlement codes, downloads,
              Microsoft Store testing, and release-blocking issues.
            </p>

            <div className="mt-8">
              <ContactSupportForm />
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {contactOptions.map((option) => {
                const Icon = option.icon;
                const toneClass =
                  option.tone === "blue"
                    ? "border-[#8fc6f2]/30 bg-[#8fc6f2]/10 text-[#8fc6f2]"
                    : option.tone === "amber"
                      ? "border-amber-300/30 bg-amber-400/10 text-amber-200"
                      : "border-white/15 bg-white/[0.04] text-white";

                return (
                  <a
                    key={option.title}
                    href={option.href}
                    className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-colors hover:border-[#8fc6f2]/35 hover:bg-white/[0.06]"
                  >
                    <span
                      className={`inline-flex size-10 items-center justify-center rounded-xl border ${toneClass}`}
                    >
                      <Icon className="size-5" />
                    </span>
                    <h2 className="mt-4 text-lg font-semibold text-white">{option.title}</h2>
                    <p className="mt-2 min-h-20 text-sm leading-relaxed text-gray-300">
                      {option.description}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#8fc6f2]">
                      {option.label}
                      <ExternalLink className="size-3.5" />
                    </span>
                  </a>
                );
              })}
            </div>

            <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex items-start gap-4">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-emerald-300/25 bg-emerald-400/10 text-emerald-200">
                  <LifeBuoy className="size-5" />
                </span>
                <div>
                  <h2 className="text-xl font-semibold text-white">Support Hours</h2>
                  <p className="mt-2 text-sm leading-relaxed text-gray-300">
                    Live support requests are handled by email. Urgent launch, install,
                    authentication, and security issues are prioritized first.
                  </p>
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-white">
                        <Clock3 className="size-4 text-[#8fc6f2]" />
                        Priority support
                      </div>
                      <p className="mt-2 text-sm text-gray-300">
                        Store submission, installer, auth, entitlement, and security issues.
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-white">
                        <Mail className="size-4 text-[#8fc6f2]" />
                        Direct contact
                      </div>
                      <p className="mt-2 text-sm text-gray-300">{SUPPORT_EMAIL}</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </section>

          <aside className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <div className="flex items-center gap-3">
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-amber-300/30 bg-amber-400/10 text-amber-200">
                <AlertTriangle className="size-5" />
              </span>
              <h2 className="text-lg font-semibold text-white">Include This</h2>
            </div>
            <ul className="mt-5 space-y-3 text-sm text-gray-300">
              {supportChecklist.map((item) => (
                <li key={item} className="flex gap-3">
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8fc6f2]"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 rounded-xl border border-white/10 bg-black/20 p-4">
              <p className="text-sm font-semibold text-white">Microsoft Store testers</p>
              <p className="mt-2 text-sm leading-relaxed text-gray-300">
                For certification support, include the Store submission ID, package version,
                test account email, and the exact certification step that failed.
              </p>
            </div>
          </aside>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-6 pb-20 pt-24 sm:px-10">
      <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
        Back to home
      </Link>
      <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
        {page.title}
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-gray-300">{page.description}</p>

      <section className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-white">Quick Access</h2>
        <ul className="mt-4 space-y-3 text-gray-300">
          {page.points.map((point) => (
            <li key={point} className="flex gap-3">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-400" aria-hidden="true" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
