"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Download, Menu, X } from "lucide-react";

const navLinks = [
  { label: "Features", href: "/#features" },
  { label: "How it works", href: "/#workflow" },
  { label: "Windows", href: "/windows" },
  { label: "BYOK", href: "/byok" },
  { label: "Blog", href: "/blog" },
  { label: "Download", href: "/download" },
  { label: "Support", href: "/support" },
] as const;

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  return (
    <>
      <nav
        className={`fixed inset-x-0 top-0 z-50 border-b px-5 py-3 transition-colors ${
          scrolled
            ? "border-[var(--line)] bg-[var(--surface)] backdrop-blur-xl"
            : "border-transparent bg-transparent backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
          <Link href="/" className="flex items-center gap-3" aria-label="maxee home">
            <span className="brand-logo-shell brand-logo-shell-lg">
              <Image
                src="/maxee-logo-icon-bw.png"
                alt="maxee"
                width={42}
                height={42}
                className="brand-logo-img"
                priority
              />
            </span>
            <span className="font-display text-[17px] font-bold tracking-tight text-[var(--foreground)]">
              maxee
            </span>
          </Link>

          <div className="hidden items-center gap-8 text-[14px] font-semibold text-[var(--text-body)] md:flex">
            {navLinks.map((link) => (
              <Link key={link.href} href={link.href} className="transition-colors hover:text-[var(--accent)]">
                {link.label}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <Link href="/download" className="primary-button hidden sm:inline-flex">
              <Download className="h-4 w-4" />
              Download
            </Link>
            <button
              type="button"
              onClick={() => setIsOpen((value) => !value)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--foreground)] shadow-sm md:hidden"
              aria-label="Toggle navigation"
            >
              {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </nav>

      {isOpen ? (
        <div className="fixed inset-0 z-40 bg-black/20 md:hidden" onClick={() => setIsOpen(false)}>
          <div
            className="absolute right-3 top-3 w-[min(330px,calc(100vw-24px))] rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--foreground)]">Menu</span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-bg)]"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5 text-[var(--foreground)]" />
              </button>
            </div>
            <div className="mt-6 grid gap-2">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setIsOpen(false)}
                  className="rounded-2xl px-4 py-3 text-base font-semibold text-[var(--foreground)] hover:bg-[var(--accent-bg)] hover:text-[var(--accent)]"
                >
                  {link.label}
                </Link>
              ))}
            </div>
            <Link
              href="/download"
              onClick={() => setIsOpen(false)}
              className="primary-button mt-5 w-full"
            >
              <Download className="h-4 w-4" />
              Download for Windows
            </Link>
          </div>
        </div>
      ) : null}
    </>
  );
}
