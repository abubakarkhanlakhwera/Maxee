import Image from "next/image";
import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-container site-footer-grid">
        <div>
          <div className="flex items-center gap-3">
            <span className="brand-logo-shell brand-logo-shell-sm">
              <Image
                src="/maxee-logo-icon-bw.png"
                alt="maxee"
                width={32}
                height={32}
                className="brand-logo-img"
              />
            </span>
            <span className="font-display font-bold text-[var(--foreground)]">maxee</span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-6 text-[var(--text-body)]">
            Live meeting intelligence for Windows, built around user-controlled AI
            workflows.
          </p>
        </div>

        <div className="site-footer-links">
          <div>
            <p>Product</p>
            <Link href="/download">Download</Link>
            <Link href="/windows">Windows app</Link>
            <Link href="/byok">BYOK</Link>
            <Link href="/status">Status</Link>
          </div>
          <div>
            <p>Resources</p>
            <Link href="/blog">Blog</Link>
            <Link href="/resources">Resources</Link>
            <Link href="/support/help-center">Help center</Link>
          </div>
          <div>
            <p>Company</p>
            <Link href="/about">About</Link>
            <Link href="/legal/privacy-policy">Privacy</Link>
            <Link href="/legal/terms-of-service">Terms</Link>
          </div>
          <div>
            <p>Support</p>
            <Link href="/support/contact-us">Contact</Link>
            <Link href="/support">Support</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
