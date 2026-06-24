import Image from "next/image";

export function ProductFrame({
  src, alt, width, height, className = "",
}: { src: string; alt: string; width: number; height: number; className?: string }) {
  return (
    <div
      className={`rounded-2xl border border-[#232a30] bg-[var(--p-bg)] p-2 ${className}`}
      style={{ boxShadow: "0 40px 80px -40px rgba(11,14,16,0.45)" }}
    >
      <div className="flex items-center gap-1.5 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-[#2a3239]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#2a3239]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#2a3239]" />
      </div>
      <Image src={src} alt={alt} width={width} height={height}
        className="w-full rounded-lg" priority />
    </div>
  );
}
