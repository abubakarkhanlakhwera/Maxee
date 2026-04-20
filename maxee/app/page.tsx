import Image from "next/image";
import Link from "next/link";
import { Bot, Cpu, Zap, Download } from "lucide-react";
import HeroScene from "@/components/three/HeroScene";

export default function Home() {
  return (
    <main className="w-full flex-col items-center justify-center selection:bg-white/20 selection:text-white">
      {/* Navigation */}
      <nav className="fixed top-0 inset-x-0 z-50 flex items-center justify-center py-4 px-6 md:px-10 border-b border-white/[0.06] bg-[#020408]/60 backdrop-blur-xl">
        <div className="w-full max-w-7xl flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group" aria-label="maxee home">
            <div className="flex bg-white/5 border border-white/10 items-center justify-center rounded-xl p-[5px] group-hover:scale-105 transition-transform duration-300">
              <Image src="/maxee-logo-icon.png" alt="Maxee logo" width={28} height={28} priority />
            </div>
            <span className="text-[17px] font-bold tracking-tight text-white">maxee</span>
          </Link>

          <div className="hidden md:flex items-center gap-10 text-[15px] font-medium text-zinc-400">
            <a href="#capabilities" className="hover:text-white transition-colors">Capabilities</a>
            <a href="#workflow" className="hover:text-white transition-colors">Workflow</a>
            <a href="#trust" className="hover:text-white transition-colors">Trust</a>
          </div>

          <div className="flex items-center gap-5">
            <Link href="/download" className="hidden sm:flex text-[14px] bg-white/10 text-white px-5 py-2.5 rounded-full font-semibold border border-white/20 hover:bg-white/16 hover:scale-105 transition-all duration-300 hover:shadow-[0_0_20px_rgba(143,198,242,0.22)]">
              Download
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative min-h-[100dvh] w-full flex items-center justify-center pt-24 overflow-hidden">
        {/* 3D Canvas Background */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          <HeroScene />
        </div>

        {/* Darken overexposed highlights from the 3D layer */}
        <div className="absolute inset-0 z-[1] bg-[#020408]/55" aria-hidden="true" />
        
        {/* Shadow Overlay to blend canvas with content bottom */}
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#020408] to-transparent z-[2]" />

        <div className="relative z-10 w-full max-w-7xl px-6 md:px-12 flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-blue-400/20 bg-blue-400/10 text-blue-300 mb-8 font-mono text-xs uppercase tracking-[0.2em]">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
            Desktop Intelligence For Calls
          </div>
          
          <h1 className="text-5xl sm:text-6xl md:text-[5.5rem] leading-[1.05] tracking-tighter text-white font-semibold max-w-5xl mx-auto mb-8">
            Think faster in every meeting with live strategic guidance.
          </h1>
          
          <p className="text-lg md:text-xl text-zinc-400 max-w-2xl mx-auto leading-relaxed mb-10">
            maxee listens, synthesizes, and surfaces what matters in real time so you can stay
            present while operating with complete context.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            <Link href="/download" className="flex items-center gap-2 bg-gradient-to-r from-[#223a52] to-[#2d4c6a] text-white px-8 py-4 rounded-full font-semibold text-lg border border-[#8fc6f2]/35 hover:scale-105 transition-all duration-300 shadow-[0_0_30px_rgba(143,198,242,0.2)] hover:shadow-[0_0_44px_rgba(143,198,242,0.32)]">
              <Download className="h-5 w-5" />
              Download for Windows
            </Link>
            <a href="#capabilities" className="flex items-center gap-2 bg-white/5 border border-white/10 text-white px-8 py-4 rounded-full font-medium text-lg hover:bg-white/10 transition-all duration-300">
              Explore platform
            </a>
          </div>

          <div className="mt-20 grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-3xl mx-auto w-full">
            <div className="bento-card py-5 px-6 rounded-2xl flex flex-col items-center justify-center">
              <p className="text-2xl font-bold text-white mb-1 tracking-tight">45 ms</p>
              <p className="text-sm font-medium text-zinc-500 uppercase tracking-wide">overlay response</p>
            </div>
            <div className="bento-card py-5 px-6 rounded-2xl flex flex-col items-center justify-center">
              <p className="text-2xl font-bold text-white mb-1 tracking-tight">24/7</p>
              <p className="text-sm font-medium text-zinc-500 uppercase tracking-wide">assistant uptime</p>
            </div>
            <div className="bento-card py-5 px-6 rounded-2xl flex flex-col items-center justify-center">
              <p className="text-2xl font-bold text-white mb-1 tracking-tight">100%</p>
              <p className="text-sm font-medium text-zinc-500 uppercase tracking-wide">key-level clarity</p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area Container */}
      <div className="relative z-10 bg-[#020408] w-full flex flex-col items-center pt-24 px-6 md:px-12 pb-32">
        <div className="max-w-7xl w-full flex flex-col gap-32">
          
          {/* Capabilities Section */}
          <section id="capabilities" className="scroll-mt-32">
            <div className="mb-14">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2] mb-4">Capabilities</p>
              <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white max-w-3xl">
                Designed for teams that cannot afford a fuzzy signal.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bento-card group p-8 rounded-3xl">
                <Cpu className="h-10 w-10 text-[#f8d9a4] mb-6 group-hover:scale-110 transition-transform" />
                <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">Local performance</h3>
                <p className="text-zinc-400 leading-relaxed">
                  Native desktop execution keeps latency low and allows focused performance tuning for
                  long, complex sessions.
                </p>
              </div>

              <div className="bento-card group p-8 rounded-3xl">
                <Zap className="h-10 w-10 text-[#f8d9a4] mb-6 group-hover:scale-110 transition-transform" />
                <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">Realtime strategy</h3>
                <p className="text-zinc-400 leading-relaxed">
                  Receive context cues, risk flags, and talking-point reinforcement while the
                  conversation is unfolding.
                </p>
              </div>

              <div className="bento-card group p-8 rounded-3xl">
                <Bot className="h-10 w-10 text-[#f8d9a4] mb-6 group-hover:scale-110 transition-transform" />
                <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">Invisible layer</h3>
                <p className="text-zinc-400 leading-relaxed">
                  maxee stays out of your visual clutter, surfacing only high-confidence guidance when
                  it influences outcomes.
                </p>
              </div>
            </div>
          </section>

          {/* Workflow Section */}
          <section id="workflow" className="scroll-mt-32">
            <div className="mb-14">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2] mb-4">Workflow</p>
              <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white max-w-3xl">
                Set up in minutes. Optimize every call after that.
              </h2>
            </div>
            
            <div className="grid grid-cols-1 gap-6">
              <div className="bento-card p-6 md:p-8 rounded-3xl flex flex-col md:flex-row items-start md:items-center gap-6">
                <div className="flex-shrink-0 flex items-center justify-center w-14 h-14 rounded-full bg-white/5 border border-white/10 font-mono text-[#8fc6f2] text-lg">01</div>
                <div>
                  <h3 className="text-xl font-semibold text-white mb-2 tracking-tight">Install and connect model providers</h3>
                  <p className="text-zinc-400 leading-relaxed">Configure your preferred AI keys and define operating modes for each call type.</p>
                </div>
              </div>

              <div className="bento-card p-6 md:p-8 rounded-3xl flex flex-col md:flex-row items-start md:items-center gap-6">
                <div className="flex-shrink-0 flex items-center justify-center w-14 h-14 rounded-full bg-white/5 border border-white/10 font-mono text-[#8fc6f2] text-lg">02</div>
                <div>
                  <h3 className="text-xl font-semibold text-white mb-2 tracking-tight">Run meetings with active monitoring</h3>
                  <p className="text-zinc-400 leading-relaxed">maxee tracks discussion arcs and gives tactical guidance without disrupting your flow.</p>
                </div>
              </div>

              <div className="bento-card p-6 md:p-8 rounded-3xl flex flex-col md:flex-row items-start md:items-center gap-6">
                <div className="flex-shrink-0 flex items-center justify-center w-14 h-14 rounded-full bg-white/5 border border-white/10 font-mono text-[#8fc6f2] text-lg">03</div>
                <div>
                  <h3 className="text-xl font-semibold text-white mb-2 tracking-tight">Review outcomes and optimize strategy</h3>
                  <p className="text-zinc-400 leading-relaxed">Study traces, tune prompts, and roll changes forward into your next critical conversation.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Trust Section */}
          <section id="trust" className="scroll-mt-32">
            <div className="mb-14">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2] mb-4">Trust and control</p>
              <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white max-w-4xl">
                Move fast without skipping legal, security, and operations discipline.
              </h2>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
              <div className="bento-card p-8 rounded-3xl">
                <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">Transparent data model</h3>
                <p className="text-zinc-400 leading-relaxed">Understand what is collected, why it is processed, and how long records are kept.</p>
              </div>
              <div className="bento-card p-8 rounded-3xl">
                <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">Provider accountability</h3>
                <p className="text-zinc-400 leading-relaxed">Use bring-your-own-key architecture to keep your AI costs and vendor exposure clear.</p>
              </div>
              <div className="bento-card p-8 rounded-3xl">
                <h3 className="text-xl font-semibold text-white mb-3 tracking-tight">Operational transparency</h3>
                <p className="text-zinc-400 leading-relaxed">Check service health at any time and access support directly in the loop.</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              <Link href="/legal/privacy-policy" className="px-5 py-2.5 rounded-full border border-white/10 hover:bg-white/5 text-zinc-300 hover:text-white transition-colors text-sm font-medium">Privacy Policy</Link>
              <Link href="/legal/terms-of-service" className="px-5 py-2.5 rounded-full border border-white/10 hover:bg-white/5 text-zinc-300 hover:text-white transition-colors text-sm font-medium">Terms of Service</Link>
              <Link href="/legal/subprocessors" className="px-5 py-2.5 rounded-full border border-white/10 hover:bg-white/5 text-zinc-300 hover:text-white transition-colors text-sm font-medium">Subprocessors</Link>
              <Link href="/status" className="px-5 py-2.5 rounded-full border border-white/10 hover:bg-white/5 text-zinc-300 hover:text-white transition-colors text-sm font-medium flex items-center gap-2">
                System Status
              </Link>
            </div>
          </section>

          {/* CTA Footer Panel */}
          <section className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-12 md:p-20 text-center">
            <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/3 w-[800px] h-[800px] bg-[#8fc6f2]/10 blur-[120px] rounded-full pointer-events-none" />
            
            <div className="relative z-10 max-w-3xl mx-auto">
              <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white mb-6">
                Install maxee and run your next meeting with real-time leverage.
              </h2>
              <p className="text-xl text-zinc-400 mb-10">
                Start free, connect your own model keys, and keep visibility over usage from day one.
              </p>
              <div className="flex justify-center gap-4">
                <Link href="/download" className="flex items-center gap-2 bg-gradient-to-r from-[#223a52] to-[#2d4c6a] text-white px-8 py-4 rounded-full font-semibold text-lg border border-[#8fc6f2]/35 hover:scale-105 transition-transform duration-300 shadow-[0_0_28px_rgba(143,198,242,0.24)] hover:shadow-[0_0_40px_rgba(143,198,242,0.3)]">
                  <Download className="h-5 w-5" />
                  Download desktop app
                </Link>
              </div>
            </div>
          </section>

          {/* Footer */}
          <footer className="pt-10 border-t border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center p-[3px]">
                  <Image src="/maxee-logo-icon.png" alt="Maxee logo" width={24} height={24} />
                </div>
                <span className="text-lg font-bold text-white tracking-tight">maxee</span>
              </div>
              <p className="text-sm text-zinc-500 max-w-xs">
                Meeting intelligence for operators, founders, and teams that perform best with live, reliable context.
              </p>
            </div>
            
            <div className="flex gap-16 text-sm">
              <div className="flex flex-col gap-3">
                <p className="font-semibold text-white mb-1">Resources</p>
                <Link href="/resources/press" className="text-zinc-500 hover:text-white transition-colors">Press</Link>
              </div>
              <div className="flex flex-col gap-3">
                <p className="font-semibold text-white mb-1">Legal</p>
                <Link href="/legal/privacy-policy" className="text-zinc-500 hover:text-white transition-colors">Privacy</Link>
                <Link href="/legal/terms-of-service" className="text-zinc-500 hover:text-white transition-colors">Terms of Service</Link>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </main>
  );
}
