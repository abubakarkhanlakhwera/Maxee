import Image from "next/image";
import Link from "next/link";
import {
  Bot, Cpu, Zap, Download, Key, Activity,
  ArrowRight, Eye, BarChart3,
  Sparkles,
} from "lucide-react";
import Navbar from "@/components/ui/Navbar";

export default function Home() {
  return (
    <main className="w-full flex-col items-center justify-center selection:bg-white/20 selection:text-white">
      <Navbar />

      {/* ── Hero Section ──────────────────────────────────────── */}
      <section className="relative min-h-[100dvh] w-full flex items-center justify-center pt-24 overflow-hidden">
        <div className="absolute inset-0 z-0 pointer-events-none hero-static-bg" aria-hidden="true" />
        <div className="absolute inset-0 z-[1] bg-[#020408]/55" aria-hidden="true" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#020408] to-transparent z-[2]" />

        {/* Ambient gradient orbs */}
        <div className="gradient-orb gradient-orb-blue w-[600px] h-[600px] -top-48 -right-48 z-[1]" />
        <div className="gradient-orb gradient-orb-teal w-[400px] h-[400px] bottom-20 -left-32 z-[1]" />

        <div className="relative z-10 w-full min-w-0 max-w-7xl px-4 sm:px-6 md:px-12 flex flex-col items-center text-center">
          <div className="inline-flex max-w-full items-center justify-center gap-2 whitespace-normal px-4 py-1.5 rounded-full border border-[#11d5bf]/25 bg-[#11d5bf]/10 text-[#11d5bf] mb-8 font-mono text-[0.68rem] uppercase tracking-[0.14em] sm:text-xs sm:tracking-[0.2em]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#11d5bf] animate-pulse" />
            Desktop Intelligence — Now Available
          </div>

          <h1 className="w-full max-w-5xl break-words text-4xl sm:text-6xl md:text-[5.5rem] leading-[1.05] tracking-tighter font-semibold mx-auto mb-8">
            <span className="text-gradient">Think faster in every meeting</span>
            <br />
            <span className="text-gradient-cool">with live strategic guidance.</span>
          </h1>

          <p className="text-lg md:text-xl text-zinc-400 max-w-2xl mx-auto leading-relaxed mb-10">
            maxee listens, synthesizes, and surfaces what matters in real time — so you stay
            present while operating with complete context. Bring your own API key. Track every dollar.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            <Link href="/download" className="group flex w-full max-w-xs items-center justify-center gap-2 bg-gradient-to-r from-[#1a3a52] to-[#234d6b] text-white px-8 py-4 rounded-full font-semibold text-base sm:w-auto sm:text-lg border border-[#8fc6f2]/30 hover:scale-105 transition-all duration-300 shadow-[0_0_30px_rgba(143,198,242,0.2)] hover:shadow-[0_0_50px_rgba(143,198,242,0.35)]">
              <Download className="h-5 w-5" />
              Download for Windows
              <ArrowRight className="h-4 w-4 opacity-0 -ml-2 group-hover:opacity-100 group-hover:ml-0 transition-all duration-300" />
            </Link>
            <a href="#capabilities" className="flex w-full max-w-xs items-center justify-center gap-2 bg-white/5 border border-white/10 text-white px-8 py-4 rounded-full font-medium text-base sm:w-auto sm:text-lg hover:bg-white/10 transition-all duration-300">
              Explore platform
            </a>
          </div>

          {/* Hero Product Mockup */}
          <div className="mt-16 w-full max-w-4xl mx-auto animate-float">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-t from-[#020408] via-transparent to-transparent z-10 pointer-events-none" />
              <Image
                src="/hero-mockup.png"
                alt="maxee desktop app — dashboard with cost analytics and session history"
                width={1400}
                height={900}
                sizes="(max-width: 768px) 92vw, (max-width: 1200px) 80vw, 900px"
                quality={70}
                className="w-full h-auto rounded-2xl border border-white/10 shadow-[0_20px_80px_rgba(143,198,242,0.12)]"
                priority
              />
            </div>
          </div>

          {/* Stats Row */}
          <div className="mt-20 grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-3xl mx-auto w-full" data-reveal="stats">
            {[
              { value: "45 ms", label: "overlay response" },
              { value: "24/7", label: "assistant uptime" },
              { value: "100%", label: "cost transparency" },
            ].map((stat) => (
              <div key={stat.label} className="bento-card py-5 px-6 rounded-2xl flex flex-col items-center justify-center shimmer">
                <p className="text-2xl font-bold text-white mb-1 tracking-tight">{stat.value}</p>
                <p className="text-sm font-medium text-zinc-300 uppercase tracking-wide">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Main Content Container ────────────────────────────── */}
      <div className="relative z-10 bg-[#020408] w-full flex flex-col items-center pt-24 px-6 md:px-12 pb-32">
        <div className="max-w-7xl w-full flex flex-col gap-40">

          {/* ── Social Proof ──────────────────────────────────── */}
          <section data-reveal="social-proof" className="text-center">
            <p className="text-sm font-medium text-zinc-300 uppercase tracking-widest mb-8">
              Built for operators who demand precision
            </p>
            <div className="flex flex-wrap items-center justify-center gap-8 md:gap-14">
              {[
                { img: "/badges/encrypted.png", label: "End-to-End Encrypted" },
                { img: "/badges/byok.png", label: "BYOK Architecture" },
                { icon: Activity, label: "99.9% Uptime" },
                { img: "/badges/cost-visible.png", label: "Full Cost Visibility" },
                { img: "/badges/soc2.png", label: "SOC 2 Ready" },
              ].map((badge) => (
                <div key={badge.label} className="flex items-center justify-center group cursor-default">
                  {badge.img ? (
                    <Image 
                      src={badge.img} 
                      alt={badge.label} 
                      width={120} 
                      height={40} 
                      className="h-8 w-auto opacity-60 group-hover:opacity-100 transition-opacity" 
                    />
                  ) : badge.icon ? (
                    <div className="flex items-center gap-2 text-zinc-300 group-hover:text-zinc-200 transition-colors duration-300">
                      <badge.icon className="h-4 w-4" />
                      <span className="text-sm font-medium">{badge.label}</span>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </section>

          <div className="section-divider" />

          {/* ── Capabilities ──────────────────────────────────── */}
          <section id="capabilities" className="scroll-mt-32" data-reveal="capabilities">
            <div className="mb-14">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#11d5bf] mb-4">Capabilities</p>
              <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white max-w-3xl">
                Designed for teams that cannot afford a fuzzy signal.
              </h2>
            </div>

            {/* Bento Grid — asymmetric */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Featured card — spans 2 cols on desktop */}
              <div className="bento-card group p-8 md:p-10 rounded-3xl md:col-span-2 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-80 h-80 gradient-orb gradient-orb-blue opacity-10 -translate-y-1/2 translate-x-1/3" />
                <div className="relative z-10 flex flex-col md:flex-row gap-6 items-start">
                  <div className="flex-1">
                    <Eye className="h-10 w-10 text-[#8fc6f2] mb-6 group-hover:scale-110 transition-transform" />
                    <h3 className="text-2xl font-semibold text-white mb-3 tracking-tight">Realtime strategy engine</h3>
                    <p className="text-zinc-400 leading-relaxed max-w-xl">
                      Receive context cues, risk flags, and talking-point reinforcement while the conversation unfolds.
                      maxee processes your meeting audio and surfaces only high-confidence signals when they can
                      influence the outcome.
                    </p>
                  </div>
                  <Image
                    src="/features/realtime-intelligence.png"
                    alt="Realtime intelligence illustration"
                    width={200}
                    height={150}
                    className="hidden md:block w-44 h-auto opacity-80 group-hover:opacity-100 transition-opacity rounded-xl"
                  />
                </div>
              </div>

              <div className="bento-card group p-8 rounded-3xl">
                <Cpu className="h-10 w-10 text-[#f8d9a4] mb-6 group-hover:scale-110 transition-transform" />
                <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">Local performance</h3>
                <p className="text-zinc-400 leading-relaxed">
                  Native desktop execution keeps latency low and allows focused performance tuning for
                  long, complex sessions.
                </p>
              </div>

              <div className="bento-card group p-8 rounded-3xl">
                <Bot className="h-10 w-10 text-[#11d5bf] mb-6 group-hover:scale-110 transition-transform" />
                <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">Invisible layer</h3>
                <p className="text-zinc-400 leading-relaxed">
                  maxee stays out of your visual clutter, surfacing only when
                  it matters — as an unobtrusive overlay.
                </p>
              </div>

              <div className="bento-card group p-8 rounded-3xl md:col-span-2 relative overflow-hidden">
                <div className="absolute bottom-0 left-0 w-60 h-60 gradient-orb gradient-orb-warm opacity-10 translate-y-1/2 -translate-x-1/3" />
                <div className="relative z-10 flex flex-col md:flex-row gap-6 items-start">
                  <div className="flex-1">
                    <BarChart3 className="h-10 w-10 text-[#f8d9a4] mb-6 group-hover:scale-110 transition-transform" />
                    <h3 className="text-2xl font-semibold text-white mb-3 tracking-tight">Transparent cost tracking</h3>
                    <p className="text-zinc-400 leading-relaxed max-w-xl">
                      See exactly what every AI interaction costs. Session-level cost breakdowns, daily analytics,
                      and per-model usage tracking — so you never get a surprise bill.
                    </p>
                  </div>
                  <Image
                    src="/features/cost-transparency.png"
                    alt="Cost transparency illustration"
                    width={200}
                    height={150}
                    className="hidden md:block w-44 h-auto opacity-80 group-hover:opacity-100 transition-opacity rounded-xl"
                  />
                </div>
              </div>
            </div>
          </section>

          <div className="section-divider" />

          {/* ── Workflow / How It Works ────────────────────────── */}
          <section id="workflow" className="scroll-mt-32" data-reveal="workflow">
            <div className="mb-14">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#11d5bf] mb-4">How it works</p>
              <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white max-w-3xl">
                Set up in minutes. Optimize every call after that.
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-0">
              {[
                {
                  step: "01",
                  title: "Install and connect model providers",
                  desc: "Download maxee, add your preferred AI API keys (OpenAI, Anthropic, Gemini, Groq), and define operating modes for each call type.",
                  icon: Key,
                },
                {
                  step: "02",
                  title: "Run meetings with active monitoring",
                  desc: "maxee captures audio, tracks discussion arcs, and provides tactical guidance as an unobtrusive overlay — without disrupting your flow.",
                  icon: Zap,
                },
                {
                  step: "03",
                  title: "Review outcomes and optimize",
                  desc: "Study session traces, review costs, tune your system prompts, and roll improvements forward into every future conversation.",
                  icon: Sparkles,
                },
              ].map((item, i) => (
                <div key={item.step} className="relative">
                  {i < 2 && <div className="step-connector" />}
                  <div className="bento-card p-6 md:p-8 rounded-3xl flex flex-col md:flex-row items-start md:items-center gap-6 mb-6">
                    <div className="flex-shrink-0 flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-[#8fc6f2]/15 to-[#11d5bf]/10 border border-[#8fc6f2]/20 font-mono text-[#8fc6f2] text-lg">
                      {item.step}
                    </div>
                    <div className="flex-1">
                      <h3 className="text-xl font-semibold text-white mb-2 tracking-tight">{item.title}</h3>
                      <p className="text-zinc-400 leading-relaxed">{item.desc}</p>
                    </div>
                    <item.icon className="hidden md:block h-8 w-8 text-zinc-400 flex-shrink-0" />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="section-divider" />

          {/* ── Access / Promo Gate ────────────────────────────── */}
          <section id="access" className="scroll-mt-32" data-reveal="access">
            <div className="mb-14">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#11d5bf] mb-4">Download</p>
              <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white max-w-4xl">
                Download maxee and get started in minutes.
              </h2>
              <p className="mt-4 text-lg text-zinc-400 max-w-2xl">
                The desktop app is available for Windows. Download the installer and sign in to
                start your first session.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: Download,
                  title: "Download the app",
                  desc: "Get the Windows installer. 9 MB, installs in under a minute.",
                },
                {
                  icon: Key,
                  title: "Add your own API keys",
                  desc: "Bring keys from OpenAI, Anthropic, Gemini, or Groq. Your keys, your control, your cost visibility.",
                },
                {
                  icon: Zap,
                  title: "Start your first session",
                  desc: "Launch maxee during any call. Get real-time guidance and review full session traces afterward.",
                },
              ].map((card) => (
                <div key={card.title} className="glass-card p-8 rounded-3xl group">
                  <card.icon className="h-10 w-10 text-[#8fc6f2] mb-6 group-hover:scale-110 transition-transform" />
                  <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">{card.title}</h3>
                  <p className="text-zinc-400 leading-relaxed">{card.desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 flex justify-center">
              <Link href="/download" className="group flex items-center gap-2 bg-gradient-to-r from-[#1a3a52] to-[#234d6b] text-white px-8 py-4 rounded-full font-semibold text-lg border border-[#8fc6f2]/30 hover:scale-105 transition-all duration-300 shadow-[0_0_24px_rgba(143,198,242,0.18)]">
                <Download className="h-5 w-5" />
                Go to Download Page
                <ArrowRight className="h-4 w-4 opacity-0 -ml-2 group-hover:opacity-100 group-hover:ml-0 transition-all duration-300" />
              </Link>
            </div>
          </section>

          <div className="section-divider" />

          {/* ── Trust ─────────────────────────────────────────── */}
          <section id="trust" className="scroll-mt-32" data-reveal="trust">
            <div className="mb-14">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#11d5bf] mb-4">Trust and control</p>
              <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white max-w-4xl">
                Move fast without skipping security, legal, and operations discipline.
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
              {[
                {
                  icon: Eye,
                  title: "Transparent data model",
                  desc: "Understand what is collected, why it is processed, and how long records are kept.",
                },
                {
                  icon: Key,
                  title: "Provider accountability",
                  desc: "Bring-your-own-key architecture keeps your AI costs and vendor exposure clear.",
                },
                {
                  icon: Activity,
                  title: "Operational transparency",
                  desc: "Check service health at any time and access support directly in the loop.",
                },
              ].map((card) => (
                <div key={card.title} className="bento-card p-8 rounded-3xl group">
                  <card.icon className="h-8 w-8 text-[#11d5bf] mb-5 group-hover:scale-110 transition-transform" />
                  <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">{card.title}</h3>
                  <p className="text-zinc-400 leading-relaxed">{card.desc}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
              {[
                { label: "Privacy Policy", href: "/legal/privacy-policy" },
                { label: "Terms of Service", href: "/legal/terms-of-service" },
                { label: "Subprocessors", href: "/legal/subprocessors" },
                { label: "System Status", href: "/status" },
              ].map((link) => (
                <Link key={link.href} href={link.href} className="px-5 py-2.5 rounded-full border border-white/10 hover:bg-white/5 text-zinc-400 hover:text-white transition-all text-sm font-medium">
                  {link.label}
                </Link>
              ))}
            </div>
          </section>

          {/* ── CTA Panel ─────────────────────────────────────── */}
          <section className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-12 md:p-20 text-center" data-reveal="cta">
            <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/3 w-[800px] h-[800px] bg-[#8fc6f2]/10 blur-[120px] rounded-full pointer-events-none" />
            <div className="absolute bottom-0 left-0 translate-y-1/2 -translate-x-1/3 w-[600px] h-[600px] bg-[#11d5bf]/8 blur-[100px] rounded-full pointer-events-none" />

            <div className="relative z-10 max-w-3xl mx-auto">
              <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white mb-6">
                Ready to run your next meeting with real-time leverage?
              </h2>
              <p className="text-xl text-zinc-400 mb-10">
                Download maxee, connect your own model keys, and see exactly what every interaction costs from day one.
              </p>
              <div className="flex flex-col sm:flex-row justify-center gap-4">
                <Link href="/download" className="group flex items-center justify-center gap-2 bg-gradient-to-r from-[#1a3a52] to-[#234d6b] text-white px-8 py-4 rounded-full font-semibold text-lg border border-[#8fc6f2]/35 hover:scale-105 transition-transform duration-300 shadow-[0_0_28px_rgba(143,198,242,0.24)]">
                  <Download className="h-5 w-5" />
                  Download desktop app
                </Link>
                <Link href="/support/contact-us" className="flex items-center justify-center gap-2 bg-white/5 border border-white/10 text-white px-8 py-4 rounded-full font-medium text-lg hover:bg-white/10 transition-all">
                  Contact us
                </Link>
              </div>
            </div>
          </section>

          {/* ── Footer ────────────────────────────────────────── */}
          <footer className="pt-16 border-t border-white/10">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-10 mb-16">
              {/* Brand column */}
              <div className="col-span-2 md:col-span-1">
                <div className="flex items-center gap-2 mb-4">
                  <div className="brand-logo-shell brand-logo-shell-sm w-8 h-8 flex items-center justify-center">
                    <Image src="/maxee-logo-icon.png" alt="Maxee logo" width={32} height={32} className="brand-logo-img" />
                  </div>
                  <span className="text-lg font-bold text-white tracking-tight">maxee</span>
                </div>
                <p className="text-sm text-zinc-300 max-w-xs leading-relaxed">
                  Meeting intelligence for operators, founders, and teams that perform best with live, reliable context.
                </p>
              </div>

              {/* Product */}
              <div className="flex flex-col gap-3">
                <p className="font-semibold text-white text-sm mb-1">Product</p>
                <Link href="/download" className="text-sm text-zinc-300 hover:text-white transition-colors">Download</Link>
                <a href="#capabilities" className="text-sm text-zinc-300 hover:text-white transition-colors">Capabilities</a>
                <a href="#workflow" className="text-sm text-zinc-300 hover:text-white transition-colors">How It Works</a>
                <Link href="/status" className="text-sm text-zinc-300 hover:text-white transition-colors">System Status</Link>
              </div>

              {/* Resources */}
              <div className="flex flex-col gap-3">
                <p className="font-semibold text-white text-sm mb-1">Resources</p>
                <Link href="/resources/press" className="text-sm text-zinc-300 hover:text-white transition-colors">Press</Link>
                <Link href="/support/contact-us" className="text-sm text-zinc-300 hover:text-white transition-colors">Support</Link>
              </div>

              {/* Legal */}
              <div className="flex flex-col gap-3">
                <p className="font-semibold text-white text-sm mb-1">Legal</p>
                <Link href="/legal/privacy-policy" className="text-sm text-zinc-300 hover:text-white transition-colors">Privacy Policy</Link>
                <Link href="/legal/terms-of-service" className="text-sm text-zinc-300 hover:text-white transition-colors">Terms of Service</Link>
                <Link href="/legal/subprocessors" className="text-sm text-zinc-300 hover:text-white transition-colors">Subprocessors</Link>
              </div>
            </div>

            {/* Bottom bar */}
            <div className="border-t border-white/10 pt-6 pb-4 flex flex-col md:flex-row justify-between items-center gap-4">
              <p className="text-xs text-zinc-400">
                © {new Date().getFullYear()} maxee. All rights reserved.
              </p>
              <div className="flex items-center gap-6">
                <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-white transition-colors text-xs">
                  GitHub
                </a>
                <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-white transition-colors text-xs">
                  X / Twitter
                </a>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </main>
  );
}
