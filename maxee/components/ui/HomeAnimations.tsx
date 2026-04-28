"use client";

import { useEffect } from "react";

/**
 * Lightweight scroll-reveal observer.
 * Finds all elements with [data-reveal] and adds the .revealed class
 * when they enter the viewport.
 */
export default function HomeAnimations() {
  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduceMotion.matches) return;

    const sections = document.querySelectorAll("[data-reveal]");
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            // Add staggered reveal to all direct children
            const children = el.children;
            for (let i = 0; i < children.length; i++) {
              const child = children[i] as HTMLElement;
              child.style.opacity = "0";
              child.style.transform = "translateY(24px)";
              child.style.transition = `opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1) ${i * 80}ms, transform 0.6s cubic-bezier(0.16, 1, 0.3, 1) ${i * 80}ms`;

              // Trigger on next frame
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  child.style.opacity = "1";
                  child.style.transform = "translateY(0)";
                });
              });
            }
            observer.unobserve(el);
          }
        });
      },
      {
        threshold: 0.08,
        rootMargin: "0px 0px -60px 0px",
      }
    );

    sections.forEach((section) => observer.observe(section));

    return () => observer.disconnect();
  }, []);

  return null;
}
