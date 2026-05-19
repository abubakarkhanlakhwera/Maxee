import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata } from "@/lib/seo";

type LegalSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
};

type SubprocessorEntry = {
  name: string;
  purpose: string;
  region: string;
  website: string;
};

type LegalPageData = {
  title: string;
  description: string;
  effectiveDate: string;
  sections: LegalSection[];
  processors?: SubprocessorEntry[];
};

const LEGAL_PAGES = {
  "privacy-policy": {
    title: "Privacy Policy",
    description:
      "This Policy explains what information Maxee collects, why we process it, and what controls are available to users.",
    effectiveDate: "Effective date: April 20, 2026",
    sections: [
      {
        heading: "Scope",
        paragraphs: [
          "This Policy applies to Maxee website, desktop app, and related services that reference this Policy.",
          "Where Maxee acts on behalf of a business customer, that customer may be the data controller and additional contractual terms may apply.",
        ],
      },
      {
        heading: "Controller and Processor Roles",
        paragraphs: [
          "Depending on the service context, Maxee may act as a controller for account and service administration data, and as a processor for customer-submitted content handled on behalf of business customers.",
          "If you use Maxee on behalf of an organization, that organization is responsible for instructing processing and honoring end-user rights where required by law.",
        ],
      },
      {
        heading: "Information We Collect",
        bullets: [
          "Account details such as name, email, authentication identifiers, and profile metadata.",
          "Service data such as transcripts, prompts, meeting notes, screenshots, and usage events needed to deliver the product.",
          "Technical data such as device type, logs, browser details, and diagnostics for reliability and security.",
        ],
      },
      {
        heading: "How We Use Information",
        bullets: [
          "Provide and improve assistant features, sync, and support.",
          "Maintain platform safety, investigate abuse, and prevent fraud.",
          "Operate analytics, reliability monitoring, and internal reporting.",
          "Comply with legal obligations and respond to lawful requests.",
        ],
      },
      {
        heading: "Legal Bases for Processing",
        bullets: [
          "Performance of a contract (for service delivery and account operations).",
          "Legitimate interests (for security, abuse prevention, and service improvement).",
          "Consent (for optional processing where consent is required).",
          "Legal obligations (for compliance, recordkeeping, and lawful disclosures).",
        ],
      },
      {
        heading: "How We Share Information",
        paragraphs: [
          "We share data with subprocessors only when needed to operate core product functions.",
        ],
        bullets: [
          "Cloud infrastructure, model providers, and authentication vendors.",
          "Support, messaging, and security monitoring vendors.",
          "Authorities when required by applicable law.",
        ],
      },
      {
        heading: "Data Retention",
        paragraphs: [
          "We retain personal data for as long as needed to provide services, satisfy legal obligations, resolve disputes, and enforce agreements.",
          "De-identified or aggregated data may be retained for product improvement and analytics.",
          "Backups and disaster-recovery copies may retain data for a limited period after deletion until backup expiration cycles complete.",
        ],
      },
      {
        heading: "Data Residency and Hosting",
        paragraphs: [
          "Maxee uses Supabase-managed infrastructure for database, authentication, and storage functions.",
          "Project data is hosted in the deployment region selected for that project. If multi-region features are enabled, data may also be processed in any additional configured regions.",
        ],
      },
      {
        heading: "Your Privacy Rights",
        bullets: [
          "Request access, correction, deletion, or export of personal data where applicable.",
          "Withdraw consent for optional processing where consent is the legal basis.",
          "Opt out of marketing communications using unsubscribe controls.",
        ],
      },
      {
        heading: "Government Requests and Safety",
        paragraphs: [
          "Maxee may disclose data when required by law, legal process, or valid governmental request, or when necessary to protect rights, safety, and platform integrity.",
          "Where legally permitted, we may provide notice before disclosure.",
        ],
      },
      {
        heading: "Security",
        paragraphs: [
          "Maxee uses administrative, technical, and organizational safeguards to reduce unauthorized access and misuse.",
          "No system is perfectly secure, and users remain responsible for account credential protection.",
        ],
      },
      {
        heading: "Regulated Data",
        paragraphs: [
          "Maxee is not intended for regulated healthcare data (including PHI) unless you have separately completed required contractual and technical controls, including any required business associate terms and compliance add-ons.",
        ],
      },
      {
        heading: "Children",
        paragraphs: [
          "The service is not intended for children under 16. If we learn personal data was submitted by a child under 16, we will delete it where legally required.",
        ],
      },
      {
        heading: "International Transfers and Changes",
        paragraphs: [
          "Data may be processed in countries where Maxee and its subprocessors operate, subject to applicable transfer safeguards where required.",
          "We may update this Policy from time to time. Continued use of the service after an update means the revised Policy applies.",
        ],
      },
    ],
  },
  "terms-of-service": {
    title: "Terms of Service",
    description:
      "These Terms govern your use of Maxee's hosted services. The Maxee source code is free and open source under AGPL-3.0-only.",
    effectiveDate: "Effective date: April 20, 2026",
    sections: [
      {
        heading: "Acceptance and Eligibility",
        paragraphs: [
          "By accessing or using Maxee, you agree to these Terms. If you use Maxee on behalf of a company, you represent that you are authorized to bind that entity.",
          "You must comply with applicable laws where you use Maxee.",
        ],
      },
      {
        heading: "User Representations",
        bullets: [
          "You represent that you have all rights, permissions, and lawful basis needed to submit data to Maxee.",
          "You represent that your use of Maxee, including recording and transcription use cases, complies with applicable consent, employment, surveillance, and privacy laws.",
          "You will not instruct Maxee to process data where you lack authority or legal basis.",
        ],
      },
      {
        heading: "Service Scope and Free Access",
        paragraphs: [
          "Maxee is currently offered as a free open-source project with optional hosted services.",
          "Hosted services, including authentication, sync, downloads, and entitlement checks, may have limits or availability changes to protect reliability and security.",
        ],
      },
      {
        heading: "Software License and Open Source",
        paragraphs: [
          "The Maxee source code is licensed under the GNU Affero General Public License v3.0 only (AGPL-3.0-only).",
          "You may use, copy, modify, and distribute the software only under the AGPL-3.0-only terms, including the requirement that derivative and network-hosted modified versions provide corresponding source code under the same license.",
          "Closed-source or proprietary paid products require separate written permission from the copyright holder.",
          "These Terms apply to Maxee-hosted services and user accounts. They do not remove obligations imposed by AGPL-3.0-only for the open-source software itself.",
        ],
      },
      {
        heading: "Restrictions and Prohibited Conduct",
        bullets: [
          "Do not misrepresent modified versions as official Maxee releases unless you have permission to use the official project name and distribution channels.",
          "Do not scrape, data-mine, probe, or otherwise attempt unauthorized extraction of hosted service data.",
          "Do not bypass security controls, interfere with service integrity, or attempt unauthorized access.",
          "Do not use Maxee to distribute unlawful, infringing, defamatory, or abusive material.",
          "Do not use Maxee in violation of export controls, sanctions, privacy laws, or recording and monitoring laws.",
        ],
      },
      {
        heading: "Recording and Consent Responsibility",
        paragraphs: [
          "You are solely responsible for obtaining all legally required notices and consents before recording, transcribing, or analyzing conversations.",
          "Maxee is not responsible for your failure to comply with meeting, labor, wiretapping, surveillance, or data protection laws.",
        ],
      },
      {
        heading: "AI Features and Output Disclaimer",
        paragraphs: [
          "Maxee may generate AI output that can be incorrect, incomplete, delayed, or unsuitable for your use case.",
          "You are solely responsible for reviewing output and any decisions made based on it.",
          "Maxee output is not legal, medical, financial, employment, or compliance advice.",
        ],
      },
      {
        heading: "Customer Data and Integrations",
        paragraphs: [
          "You retain rights to your data. You grant Maxee the rights needed to host, process, secure, and improve the service.",
          "When you connect third-party tools or model providers, you are responsible for their configuration, terms, and lawful use.",
        ],
      },
      {
        heading: "Security and Shared Responsibility",
        bullets: [
          "Maxee operates technical safeguards, but security is a shared responsibility between Maxee and the customer.",
          "You are responsible for access management, credential security, lawful configuration of integrations, and application-level controls for your use case.",
          "If you use Supabase or related infrastructure through Maxee features, you remain responsible for selecting appropriate regions and applying required data-governance controls for your obligations.",
        ],
      },
      {
        heading: "Healthcare and Regulated Use",
        paragraphs: [
          "Do not use Maxee for regulated healthcare data (including PHI) unless all required agreements and controls are in place, including applicable business associate terms and mandated technical safeguards.",
        ],
      },
      {
        heading: "Export Controls and Sanctions",
        paragraphs: [
          "You may not use or export the service in violation of applicable export control, sanctions, or trade compliance laws.",
        ],
      },
      {
        heading: "Termination",
        paragraphs: [
          "Maxee may suspend or terminate access if these Terms are violated, if required by law, or if service abuse risks users or platform integrity.",
          "Upon termination, access rights end immediately and data handling follows our retention rules.",
        ],
      },
      {
        heading: "Dispute Resolution and Class Action Waiver",
        paragraphs: [
          "Before filing a formal claim, the parties will attempt good-faith informal resolution through written notice.",
          "To the fullest extent permitted by law, unresolved disputes may be resolved by binding arbitration on an individual basis, and not as a class, collective, consolidated, or representative action.",
          "If applicable law limits arbitration or class waivers, those limits apply only to the minimum extent required by law.",
        ],
      },
      {
        heading: "Disclaimer of Warranties",
        paragraphs: [
          "The service is provided on an AS IS and AS AVAILABLE basis without warranties of any kind, express or implied, to the fullest extent permitted by law.",
        ],
      },
      {
        heading: "Limitation of Liability",
        paragraphs: [
          "To the maximum extent permitted by law, Maxee is not liable for indirect, incidental, special, consequential, exemplary, or punitive damages, including lost profits, lost data, or business interruption.",
          "For free hosted-service users, aggregate liability is capped at USD 100 unless law requires otherwise.",
          "The open-source software is provided under AGPL-3.0-only on an AS IS basis without warranty, as stated in the license.",
        ],
      },
      {
        heading: "Indemnification",
        paragraphs: [
          "You agree to defend and indemnify Maxee against third-party claims arising from your data, your use of the service, or your breach of these Terms.",
        ],
      },
      {
        heading: "Time Limit for Claims",
        paragraphs: [
          "To the maximum extent permitted by law, any claim arising from or related to the service must be brought within one year after the claim arises, or it is permanently barred.",
        ],
      },
      {
        heading: "Miscellaneous",
        bullets: [
          "Force Majeure: Maxee is not liable for delays or failures caused by events beyond reasonable control.",
          "No Waiver: Failure to enforce a provision is not a waiver of future enforcement.",
          "Severability: If any provision is unenforceable, remaining provisions remain in effect to the maximum extent permitted by law.",
          "Entire Agreement: These Terms and incorporated policies form the complete agreement regarding the service.",
        ],
      },
      {
        heading: "Governing Law and Updates",
        paragraphs: [
          "These Terms are governed by the law set in your applicable order form or, absent one, the jurisdiction stated in Maxee legal notices.",
          "We may update these Terms periodically. Continued use after changes become effective constitutes acceptance of the revised Terms.",
        ],
      },
    ],
  },
  subprocessors: {
    title: "Subprocessors",
    description:
      "The vendors below may process data on Maxee's behalf to operate core product functions. This list may be updated as services evolve.",
    effectiveDate: "Current as of April 20, 2026",
    sections: [
      {
        heading: "How We Use Subprocessors",
        bullets: [
          "Each subprocessor is engaged for a specific operational purpose.",
          "Access is limited to the minimum needed for that purpose.",
          "Vendors are contractually required to protect data and follow applicable law.",
        ],
      },
    ],
    processors: [
      {
        name: "Supabase",
        purpose: "Managed database, auth, and storage infrastructure",
        region: "Project-selected region (varies by deployment)",
        website: "https://supabase.com",
      },
      {
        name: "OpenAI",
        purpose: "AI model processing for enabled assistant features",
        region: "United States",
        website: "https://openai.com",
      },
      {
        name: "Anthropic",
        purpose: "Optional AI model processing when configured",
        region: "United States",
        website: "https://anthropic.com",
      },
      {
        name: "Google",
        purpose: "Optional model and cloud services when configured",
        region: "United States",
        website: "https://cloud.google.com",
      },
      {
        name: "Vercel",
        purpose: "Website hosting and deployment infrastructure",
        region: "United States",
        website: "https://vercel.com",
      },
    ],
  },
} satisfies Record<string, LegalPageData>;

type LegalSlug = keyof typeof LEGAL_PAGES;

export function generateStaticParams() {
  return Object.keys(LEGAL_PAGES).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = LEGAL_PAGES[slug as LegalSlug];

  if (!page) {
    return {};
  }

  return createPageMetadata({
    title: `${page.title} - maxee Legal`,
    description: page.description,
    path: `/legal/${slug}`,
  });
}

export default async function LegalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = LEGAL_PAGES[slug as LegalSlug];

  if (!page) {
    notFound();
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
      <p className="mt-3 text-sm text-neutral-500">{page.effectiveDate}</p>

      <div className="mt-10 space-y-6">
        {page.sections.map((section) => (
          <section key={section.heading} className="subtle-card p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-neutral-950">{section.heading}</h2>

            {"paragraphs" in section && section.paragraphs && (
              <div className="mt-4 space-y-3 text-neutral-600">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph} className="leading-relaxed">
                    {paragraph}
                  </p>
                ))}
              </div>
            )}

            {"bullets" in section && section.bullets && (
              <ul className="mt-4 space-y-3 text-neutral-600">
                {section.bullets.map((point) => (
                  <li key={point} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-950" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        {"processors" in page && page.processors && (
          <section className="subtle-card p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-neutral-950">Current Subprocessors</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-left text-sm text-neutral-600">
                <thead>
                  <tr className="border-b border-neutral-200 text-neutral-500">
                    <th className="px-3 py-2 font-medium">Provider</th>
                    <th className="px-3 py-2 font-medium">Purpose</th>
                    <th className="px-3 py-2 font-medium">Region</th>
                    <th className="px-3 py-2 font-medium">Website</th>
                  </tr>
                </thead>
                <tbody>
                  {page.processors.map((processor) => (
                    <tr key={processor.name} className="border-b border-neutral-100 align-top">
                      <td className="px-3 py-3 font-semibold text-neutral-950">{processor.name}</td>
                      <td className="px-3 py-3">{processor.purpose}</td>
                      <td className="px-3 py-3">{processor.region}</td>
                      <td className="px-3 py-3">
                        <a
                          href={processor.website}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[#1d8bd8] transition-colors hover:text-[#0d6fb5]"
                        >
                          {processor.website}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
      </section>

      <SiteFooter />
    </main>
  );
}
