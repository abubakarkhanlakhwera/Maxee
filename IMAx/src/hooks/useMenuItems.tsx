import {
  Settings,
  Code,
  MessagesSquare,
  WandSparkles,
  SquareSlashIcon,
  HomeIcon,
  PowerIcon,
  GlobeIcon,
  BugIcon,
  MessageSquareTextIcon,
  BarChart3Icon,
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
      icon: WandSparkles,
      label: "System prompts",
      href: "/system-prompts",
    },
    {
      icon: Settings,
      label: "App Settings",
      href: "/settings",
    },
    {
      icon: MessageSquareTextIcon,
      label: "Responses",
      href: "/responses",
    },
    {
      icon: BarChart3Icon,
      label: "Cost Analytics",
      href: "/cost-analytics",
    },
    {
      icon: SquareSlashIcon,
      label: "Cursor & Shortcuts",
      href: "/shortcuts",
    },
    {
      icon: Code,
      label: "Dev space",
      href: "/dev-space",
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
      label: "Quit IMAx",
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
