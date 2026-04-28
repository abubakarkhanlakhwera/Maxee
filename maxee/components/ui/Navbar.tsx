"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { Menu, X, Download } from "lucide-react";

const navLinks = [
  { label: "Capabilities", href: "#capabilities" },
  { label: "How It Works", href: "#workflow" },
  { label: "Access", href: "#access" },
  { label: "Trust", href: "#trust" },
];

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  return (
    <>
      <nav
        className={`fixed top-0 inset-x-0 z-50 flex items-center justify-center py-4 px-6 md:px-10 border-b transition-all duration-500 ${
          scrolled
            ? "nav-scrolled border-white/[0.08]"
            : "border-transparent bg-transparent"
        }`}
      >
        <div className="w-full max-w-7xl flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-3 group"
            aria-label="maxee home"
          >
            <div className="brand-logo-shell brand-logo-shell-lg flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
              <Image
                src="/maxee-logo-icon.png"
                alt="Maxee logo"
                width={44}
                height={44}
                className="brand-logo-img"
                priority
              />
            </div>
            <span className="text-[17px] font-bold tracking-tight text-white">
              maxee
            </span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-10 text-[15px] font-medium text-zinc-400">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="hover:text-white transition-colors duration-200 relative group"
              >
                {link.label}
                <span className="absolute -bottom-1 left-0 w-0 h-[1px] bg-[#8fc6f2] group-hover:w-full transition-all duration-300" />
              </a>
            ))}
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/download"
              className="hidden sm:flex items-center gap-2 text-[14px] bg-white/10 text-white px-5 py-2.5 rounded-full font-semibold border border-white/20 hover:bg-white/16 hover:scale-105 transition-all duration-300 hover:shadow-[0_0_20px_rgba(143,198,242,0.22)]"
            >
              <Download className="h-4 w-4" />
              Download
            </Link>

            {/* Mobile Menu Button */}
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="md:hidden flex items-center justify-center w-10 h-10 rounded-xl bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-colors"
              aria-label="Toggle menu"
            >
              {isOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Menu Backdrop */}
      {isOpen && (
        <div
          className="mobile-menu-backdrop"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Mobile Menu */}
      <div className={`mobile-menu ${isOpen ? "open" : ""}`}>
        <div className="flex flex-col h-full px-6 pt-24 pb-8">
          <div className="flex flex-col gap-2">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setIsOpen(false)}
                className="flex items-center py-3 px-4 text-lg font-medium text-zinc-300 hover:text-white hover:bg-white/5 rounded-xl transition-colors"
              >
                {link.label}
              </a>
            ))}
          </div>

          <div className="mt-auto pt-8 border-t border-white/10">
            <Link
              href="/download"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-center gap-2 w-full bg-gradient-to-r from-[#223a52] to-[#2d4c6a] text-white px-6 py-3.5 rounded-2xl font-semibold border border-[#8fc6f2]/35 hover:scale-[1.02] transition-transform"
            >
              <Download className="h-5 w-5" />
              Download for Windows
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
