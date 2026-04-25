import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import { Button } from "@/components";
import { cn } from "@/lib/utils";
import { useLocation, useNavigate } from "react-router-dom";
import { useMenuItems, useVersion } from "@/hooks";
import { useAuthContext } from "@/contexts";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { BrandLogo } from "@/components/BrandLogo";

const SIDEBAR_KEY = "imax_sidebar_collapsed";

export const Sidebar = ({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) => {
  const { version, isLoading } = useVersion();
  const { menu, footerLinks, footerItems } = useMenuItems();
  const { session } = useAuthContext();

  const navigate = useNavigate();
  const activeRoute = useLocation().pathname;

  const openUrl = async (url: string) => {
    try {
      const { openUrl: tauriOpenUrl } = await import(
        "@tauri-apps/plugin-opener"
      );
      await tauriOpenUrl(url);
    } catch {
      window.open(url, "_blank");
    }
  };

  return (
    <aside
      className={cn(
        "flex flex-col select-none pt-2 border-r border-border/40 transition-all duration-300 overflow-hidden",
        collapsed ? "w-14" : "w-56"
      )}
    >
      {/* Profile + Logo Header */}
      <div
        className={cn(
          "flex items-center pt-10 pb-2",
          collapsed ? "justify-center px-2" : "justify-between px-4"
        )}
      >
        <div
          onClick={() => navigate("/dashboard")}
          className="flex items-center gap-1.5 cursor-pointer"
        >
          <div className="flex size-6 lg:size-7 items-center justify-center rounded-lg bg-[#8fc6f2]/10 border border-[#8fc6f2]/15 shadow-sm p-0.5 shrink-0">
            <BrandLogo className="size-full transition-all duration-300" />
          </div>
          {!collapsed && (
            <div className="flex flex-col">
              <h1 className="text-xs lg:text-md font-semibold text-foreground transition-all duration-300">
                maxee
              </h1>
              <span className="text-[8px] lg:text-[10px] text-muted-foreground -mt-1 block">
                {isLoading ? "Loading..." : `(v${version})`}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-2 py-4">
        {menu.map((item, index) => (
          <button
            onClick={() => navigate(item.href)}
            key={`${item.label}-${index}`}
            title={collapsed ? item.label : undefined}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs lg:text-sm text-sidebar-foreground/60 transition-all duration-200 hover:bg-[#8fc6f2]/8 hover:text-sidebar-foreground",
              collapsed && "justify-center px-0",
              activeRoute.includes(item.href)
                ? "font-medium bg-[#8fc6f2]/10 text-[#8fc6f2] border-l-2 border-[#8fc6f2]"
                : ""
            )}
          >
            <item.icon className="size-3 lg:size-4 transition-all duration-300 shrink-0" />
            {!collapsed && (
              <span className="flex-1 text-left">{item.label}</span>
            )}
            {!collapsed && item.count ? (
              <span className="flex size-5 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">
                {item.count}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="flex flex-col space-y-1 px-2 pb-3">
        {/* Profile avatar — bottom left */}
        <div
          className={cn(
            "flex items-center gap-3 rounded-xl px-3 py-2 mb-2 cursor-pointer transition-all duration-300 hover:bg-sidebar-accent",
            collapsed && "justify-center px-0",
            activeRoute === "/profile"
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-sidebar-foreground/70"
          )}
          onClick={() => navigate("/profile")}
          title={collapsed ? (session?.fullName || session?.email || "Profile") : undefined}
        >
          <ProfileAvatar size="sm" showDropdown={false} />
          {!collapsed && (
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-medium truncate">
                {session?.fullName || "Your Profile"}
              </span>
              <span className="text-[10px] text-muted-foreground truncate">
                {session?.email || "Not signed in"}
              </span>
            </div>
          )}
        </div>

        {!collapsed && (
          <div className="flex flex-row justify-evenly items-center gap-2 mb-3">
            {footerLinks.map((item, index) => (
              <Button
                key={`${item.title}-${index}`}
                title={item.title}
                size="sm"
                variant="outline"
                onClick={() => openUrl(item.link)}
              >
                <item.icon className="size-3 lg:size-4 transition-all duration-300" />
              </Button>
            ))}
          </div>
        )}

        {!collapsed &&
          footerItems.map((item, index) => (
            <a
              href={(item as any).href}
              onClick={(item as any).action}
              target="_blank"
              rel="noopener noreferrer"
              key={`${item.label}-${index}`}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs lg:text-sm text-sidebar-foreground/70 transition-all duration-300 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground cursor-pointer"
              )}
            >
              <div className="flex items-center gap-3">
                <item.icon className="size-3 lg:size-4 transition-all duration-300" />
                {item.label}
              </div>
            </a>
          ))}

        {/* Collapse toggle */}
        <button
          onClick={onToggle}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs lg:text-sm text-sidebar-foreground/50 hover:text-sidebar-foreground/80 transition-all duration-300 hover:bg-sidebar-accent cursor-pointer justify-center"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <PanelLeftOpenIcon className="size-4 shrink-0" />
          ) : (
            <>
              <PanelLeftCloseIcon className="size-4 shrink-0" />
              <span className="flex-1 text-left">Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
};

export { SIDEBAR_KEY };
