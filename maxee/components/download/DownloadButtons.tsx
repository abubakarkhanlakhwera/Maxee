const MS_STORE_URL = "https://apps.microsoft.com/detail/9pfnf12xmp04";
const DIRECT_MSI = "/downloads/maxee_0.1.0_x64_en-US.msi";

export function DownloadButtons({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${compact ? "" : "mt-2"}`}>
      <a href={MS_STORE_URL} target="_blank" rel="noopener noreferrer"
         aria-label="Get it from Microsoft Store">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/badges/ms-store.svg" alt="Get it from Microsoft Store"
             width={compact ? 150 : 196} height={compact ? 44 : 56} />
      </a>
      <a href={DIRECT_MSI}
         className="text-sm text-[var(--text-body)] underline-offset-4 hover:text-[var(--accent)] hover:underline">
        or download the .msi directly
      </a>
    </div>
  );
}
