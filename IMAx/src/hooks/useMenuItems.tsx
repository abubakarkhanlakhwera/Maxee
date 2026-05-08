import {
  Settings,
  MessagesSquare,
  SquareSlashIcon,
  HomeIcon,
  PowerIcon,
  GlobeIcon,
  BugIcon,
  MessageSquareTextIcon,
  KeyRoundIcon,
  LayoutGridIcon,
  ActivityIcon,
  LinkedinIcon,
  LifeBuoyIcon,
  FileTextIcon,
  ShieldIcon,
} from "lucide-react";
import { EXTERNAL_LINKS } from "@/config";

export const useMenuItems = () => {
  const menu: {
    icon: React.ElementType;
    label: string;
    href: string;
    count?: number;
  }[] = [
    {
      icon: HomeIcon,
      label: "Dashboard",
      href: "/dashboard",
    },
    {
      icon: MessagesSquare,
      label: "Chats",
      href: "/chats",
    },
    {
      icon: LayoutGridIcon,
      label: "Modes",
      href: "/modes",
    },
    {
      icon: MessageSquareTextIcon,
      label: "Responses",
      href: "/responses",
    },
    {
      icon: ActivityIcon,
      label: "Usage",
      href: "/traces",
    },
    {
      icon: SquareSlashIcon,
      label: "Cursor & Shortcuts",
      href: "/shortcuts",
    },
    {
      icon: KeyRoundIcon,
      label: "AI Setup",
      href: "/dev-space",
    },
    {
      icon: Settings,
      label: "App Settings",
      href: "/settings",
    },
  ];

  const footerItems = [
    {
      icon: LifeBuoyIcon,
      label: "Support",
      href: EXTERNAL_LINKS.support,
    },
    {
      icon: BugIcon,
      label: "Report a bug",
      href: EXTERNAL_LINKS.reportBug,
    },
    {
      icon: FileTextIcon,
      label: "Terms",
      href: EXTERNAL_LINKS.terms,
    },
    {
      icon: ShieldIcon,
      label: "Privacy",
      href: EXTERNAL_LINKS.privacy,
    },
    {
      icon: PowerIcon,
      label: "Quit maxee",
      action: async () => {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("exit_app");
        } catch {
          window.close();
        }
      },
    },
  ];

  const footerLinks: {
    title: string;
    icon: React.ElementType;
    link: string;
  }[] = [
    {
      title: "Website",
      icon: GlobeIcon,
      link: EXTERNAL_LINKS.home,
    },
    {
      title: "LinkedIn",
      icon: LinkedinIcon,
      link: EXTERNAL_LINKS.linkedin,
    },
  ];

  return {
    menu,
    footerItems,
    footerLinks,
  };
};
