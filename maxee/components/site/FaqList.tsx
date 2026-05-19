"use client";

import { ChevronDown } from "lucide-react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { FAQ_ITEMS } from "@/lib/site-content";

export function FaqList() {
  return (
    <div className="faq-list">
      {FAQ_ITEMS.map((item) => (
        <Collapsible key={item.question}>
          <CollapsibleTrigger className="faq-trigger">
            <span>{item.question}</span>
            <ChevronDown className="h-4 w-4" />
          </CollapsibleTrigger>
          <CollapsibleContent className="faq-content">{item.answer}</CollapsibleContent>
        </Collapsible>
      ))}
    </div>
  );
}
