export const MAXEE_SITE_URL = "https://www.maxee.app";

export const EXTERNAL_LINKS = {
  home: MAXEE_SITE_URL,
  download: `${MAXEE_SITE_URL}/download`,
  support: `${MAXEE_SITE_URL}/support/contact-us`,
  helpCenter: `${MAXEE_SITE_URL}/support/help-center`,
  reportBug: `${MAXEE_SITE_URL}/support/contact-us`,
  status: `${MAXEE_SITE_URL}/status`,
  privacy: `${MAXEE_SITE_URL}/legal/privacy-policy`,
  terms: `${MAXEE_SITE_URL}/legal/terms-and-conditions`,
  termsOfService: `${MAXEE_SITE_URL}/legal/terms-of-service`,
  portfolio: "https://www.abees.me/",
  linkedin: "https://www.linkedin.com/in/abubakar-khan-lakhwera/",
} as const;

export async function openExternalLink(url: string): Promise<void> {
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
