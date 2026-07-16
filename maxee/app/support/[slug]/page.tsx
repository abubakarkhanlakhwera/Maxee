import Link from "next/link";
import type { Metadata } from "next";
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
import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata } from "@/lib/seo";

const SUPPORT_EMAIL = "abubakarkhanlakhwara@gmail.com";

const SUPPORT_PAGES = {
  "help-center": {
    title: "Help Center",
    description:
      "Find setup guides, troubleshooting steps, and best practices for running maxee efficiently.",
    points: [
      "Install maxee from the official download page and launch the Windows app.",
      "Sign in with Google or email before using sync and entitlement features.",
      "Add your own AI provider keys from the desktop app before live sessions.",
      "Use Support > Contact Us for install, auth, security, or Store testing issues.",
    ],
  },
  "contact-us": {
    title: "Contact Us",
    description:
      "Get help with installation, sign-in, entitlement codes, downloads, and release testing.",
    points: [
      `Support email: ${SUPPORT_EMAIL}`,
      "Public support requests are sent to the admin support inbox.",
      "Security reports are prioritized when the subject includes SECURITY.",
    ],
  },
} as const;

type SupportSlug = keyof typeof SUPPORT_PAGES;

const contactOptions = [
  {
    title: "Priority Support",
    description: "Use this for install issues, login failures, locked analytics access, or Store testing.",
    href: `mailto:${SUPPORT_EMAIL}?subject=maxee%20priority%20support&body=Issue%3A%0A%0ADevice%20and%20Windows%20version%3A%0A%0Amaxee%20version%3A%0A%0ASteps%20to%20reproduce%3A%0A`,
    label: "Email priority support",
    icon: MessageCircle,
  },
  {
    title: "General Support",
    description: "Product questions, account help, downloads, and normal troubleshooting.",
    href: `mailto:${SUPPORT_EMAIL}?subject=maxee%20support%20request`,
    label: SUPPORT_EMAIL,
    icon: Mail,
  },
  {
    title: "Security Reports",
    description: "Report vulnerabilities, exposed tokens, auth issues, or data-access concerns.",
    href: `mailto:${SUPPORT_EMAIL}?subject=SECURITY%3A%20maxee%20report`,
    label: "Report security issue",
    icon: ShieldAlert,
  },
] as const;

const supportChecklist = [
  "Your operating system and Windows version",
  "maxee app version and download source",
  "Screenshots or exact error text",
  "Steps to reproduce the issue",
  "The sign-in email address, if the issue is account-related",
] as const;

export function generateStaticParams() {
  return Object.keys(SUPPORT_PAGES).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = SUPPORT_PAGES[slug as SupportSlug];

  if (!page) {
    return {};
  }

  return createPageMetadata({
    title: `${page.title} - maxee Support`,
    description: page.description,
    path: `/support/${slug}`,
  });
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
      <main className="site-shell">
        <Navbar />

        <section className="site-container pb-24 pt-28">
          <Link
            href="/"
            className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950"
          >
            Back to home
          </Link>

          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
            <section>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#4aa3f5]">
                Support
              </p>
              <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
                Contact maxee
              </h1>
              <p className="mt-4 max-w-2xl text-lg leading-8 text-neutral-600">
                Get help with installation, Google sign-in, entitlement codes,
                downloads, Microsoft Store testing, and release-blocking issues.
              </p>

              <div className="mt-8">
                <ContactSupportForm />
              </div>

              <div className="mt-8 grid gap-4 md:grid-cols-3">
                {contactOptions.map((option) => {
                  const Icon = option.icon;

                  return (
                    <a key={option.title} href={option.href} className="bento-card p-5">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#d7edf9] bg-[#eff8ff] text-[#1d8bd8]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <h2 className="mt-4 text-lg font-semibold text-neutral-950">
                        {option.title}
                      </h2>
                      <p className="mt-2 min-h-20 text-sm leading-6 text-neutral-600">
                        {option.description}
                      </p>
                      <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-neutral-950">
                        {option.label}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </span>
                    </a>
                  );
                })}
              </div>
            </section>

            <aside className="space-y-4">
              <section className="subtle-card p-6">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-500" />
                  <h2 className="text-lg font-semibold text-neutral-950">Include this</h2>
                </div>
                <ul className="mt-5 space-y-3 text-sm text-neutral-600">
                  {supportChecklist.map((item) => (
                    <li key={item} className="flex gap-3">
                      <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-950"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="subtle-card p-6">
                <div className="flex items-center gap-3">
                  <LifeBuoy className="h-5 w-5 text-[#1d8bd8]" />
                  <h2 className="text-lg font-semibold text-neutral-950">Support hours</h2>
                </div>
                <p className="mt-3 text-sm leading-6 text-neutral-600">
                  Support requests are handled by email. Urgent launch, install,
                  authentication, and security issues are prioritized first.
                </p>
                <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-neutral-950">
                  <Clock3 className="h-4 w-4" />
                  Reply by email after triage
                </p>
              </section>
            </aside>
          </div>
        </section>

        <SiteFooter />
      </main>
    );
  }

  return (
    <main className="site-shell">
      <Navbar />

      <section className="site-container max-w-4xl pb-24 pt-28">
        <Link
          href="/"
          className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950"
        >
          Back to home
        </Link>
        <h1 className="mt-8 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
          {page.title}
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-neutral-600">{page.description}</p>

        <section className="subtle-card mt-10 p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-neutral-950">Quick access</h2>
          <ul className="mt-4 space-y-3 text-neutral-600">
            {page.points.map((point) => (
              <li key={point} className="flex gap-3">
                <span
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-950"
                  aria-hidden="true"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>
      </section>

      <SiteFooter />
    </main>
  );
}
