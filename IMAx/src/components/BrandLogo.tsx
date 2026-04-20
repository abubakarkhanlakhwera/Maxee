import maxeeLogo from "@/assets/maxee-logo.png";

type BrandLogoProps = {
  className?: string;
  title?: string;
};

/**
 * Shared brand image used across app chrome.
 */
export const BrandLogo = ({
  className,
  title = "maxee logo",
}: BrandLogoProps) => {
  return (
    <img
      src={maxeeLogo}
      alt={title}
      className={
        className
          ? `block h-full w-full object-contain ${className}`
          : "block h-full w-full object-contain"
      }
      draggable={false}
    />
  );
};
