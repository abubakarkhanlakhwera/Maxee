/**
 * QuickActions — Renders mode-specific quick action buttons.
 * Each button dispatches its action.prompt as a chat query.
 */

import type { QuickAction } from "@/types/modes";
import {
  MessageCircle,
  Star,
  HelpCircle,
  List,
  Shield,
  Target,
  DollarSign,
  Clipboard,
  Lightbulb,
  BookOpen,
  FileText,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  "message-circle": MessageCircle,
  star: Star,
  "help-circle": HelpCircle,
  list: List,
  shield: Shield,
  target: Target,
  "dollar-sign": DollarSign,
  clipboard: Clipboard,
  lightbulb: Lightbulb,
  "book-open": BookOpen,
  "file-text": FileText,
  sparkles: Sparkles,
};

interface QuickActionsProps {
  actions: QuickAction[];
  onAction: (prompt: string) => void;
  disabled?: boolean;
}

export function QuickActions({ actions, onAction, disabled }: QuickActionsProps) {
  if (!actions || actions.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5 px-3 py-2 border-t border-zinc-700/50">
      {actions.map((action) => {
        const Icon = ICON_MAP[action.icon] || Sparkles;
        return (
          <button
            key={action.id}
            onClick={() => onAction(action.prompt)}
            disabled={disabled}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-zinc-300 bg-zinc-800/60 hover:bg-zinc-700/80 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            title={action.prompt}
          >
            <Icon className="size-3.5" />
            <span>{action.label}</span>
          </button>
        );
      })}
    </div>
  );
}
