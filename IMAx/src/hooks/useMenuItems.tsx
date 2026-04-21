import {
  Settings,
  Code,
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
} from "lucide-react";
import { GithubIcon } from "@/components";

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
      label: "Traces",
      href: "/traces",
    },
    {
      icon: SquareSlashIcon,
      label: "Cursor & Shortcuts",
      href: "/shortcuts",
    },
    {
      icon: KeyRoundIcon,
      label: "API Keys",
      href: "/api-keys",
    },
    {
      icon: Code,
      label: "Dev space",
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
      icon: BugIcon,
      label: "Report a bug",
      href: "https://github.com/IMAx-project/IMAx/issues",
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
      link: "https://github.com/IMAx-project/IMAx",
    },
    {
      title: "Github",
      icon: GithubIcon,
      link: "https://github.com/IMAx-project/IMAx",
    },
  ];

  return {
    menu,
    footerItems,
    footerLinks,
  };
};
