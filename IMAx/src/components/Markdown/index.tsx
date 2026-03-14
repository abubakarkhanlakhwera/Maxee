import React, { useMemo } from "react";
import { Streamdown } from "streamdown";
import "katex/dist/katex.min.css";
import { openUrl } from "@tauri-apps/plugin-opener";

interface MarkdownRendererProps {
  children: string;
  isStreaming?: boolean;
}

/* ────────────────────────────────────────────────────────────────────
 * Code-fence auto-detection preprocessor
 *
 * When the AI returns code WITHOUT triple-backtick fences, the markdown
 * parser treats it as plain <p> paragraphs — no code box, no syntax
 * highlighting, and chars like * _ get interpreted as bold/italic.
 *
 * This preprocessor scans for unfenced code-like lines and wraps them
 * in fences BEFORE Streamdown parses the markdown.
 * ──────────────────────────────────────────────────────────────────── */

/** High-confidence code-starter keywords (tested against trimmed line) */
const CODE_KW =
  /^(def |class \w+[\s(:{]|import |from \w+ import |for \w+ in |while .+:|if .+:|elif .+:|else:\s*$|try:\s*$|except\b|finally:\s*$|return\b|yield\b|raise\b|with\b|print\s*\(|assert\b|pass\s*$|break\s*$|continue\s*$|del\b|async\s+(def|for|with)\s|await\b|@\w+|function[\s(]|const\s|let\s|var\s|export\s|console\.\w+\s*\(|module\.exports|require\s*\(|#include\b|using\s+namespace|pub\s+(fn|struct|enum|impl)|fn\s+\w|impl\s+\w|package\s|func\s|type\s+\w|['"]{3}|if\s*\(.+\)\s*\{|else\s*\{|for\s*\(.+\)\s*\{|while\s*\(.+\)\s*\{|switch\s*\()/;

/** Assignment: `x = value` (not `x == y`) */
const ASSIGN = /^[a-zA-Z_]\w*(\.\w+)*\s*[+\-*/%]?=\s*[^\s=]/;

/** Method call: `obj.method(` */
const METHOD = /^[a-zA-Z_]\w*\.\w+\s*\(/;

/** Indented ≥ 4 spaces or tab, followed by a non-space char */
const INDENTED = /^([ ]{4,}|\t)\S/;

/** Markdown formatting — definitely NOT code */
const MD_LINE =
  /^(#{1,6}\s|[-*+]\s(?![-*+])|[0-9]+\.\s|>\s|\*\*|__|\|[^|]+\|)/;

function isCodeLine(raw: string): boolean {
  const t = raw.trim();
  if (!t) return false;
  if (MD_LINE.test(t)) return false;
  return (
    CODE_KW.test(t) ||
    INDENTED.test(raw) ||
    ASSIGN.test(t) ||
    METHOD.test(t)
  );
}

function guessLang(lines: string[]): string {
  for (const l of lines) {
    const t = l.trim();
    if (
      /^(def |class \w+[:(]|import \w|from \w+ import|print\s*\(|elif |except\b|raise |yield |with \w+ as |@\w+|['"]{3})/.test(
        t,
      )
    )
      return "python";
    if (
      /^(function |const |let |var |export |import \{|console\.|module\.|require\(|=>\s*[{(])/.test(
        t,
      )
    )
      return "javascript";
    if (/^(#include|using\s+namespace|std::)/.test(t)) return "cpp";
    if (/^(pub (fn|struct)|fn \w|impl \w|use \w|let mut )/.test(t))
      return "rust";
    if (/^(package \w|func \w)/.test(t)) return "go";
  }
  return "";
}

/**
 * Detect unfenced code blocks and wrap them in triple-backtick fences.
 *
 * During streaming the final block is left WITHOUT a closing fence so
 * Streamdown (with `isAnimating=true`) renders it as a partial code block.
 */
function ensureCodeFences(content: string, isStreaming: boolean): string {
  const lines = content.split("\n");
  const out: string[] = [];
  let buf: string[] = [];
  let inFence = false; // track existing fenced blocks

  const flush = (atEnd: boolean) => {
    // Trim trailing blank lines out of the code buffer
    const trailing: string[] = [];
    while (buf.length && buf[buf.length - 1].trim() === "") {
      trailing.push(buf.pop()!);
    }
    const nonEmpty = buf.filter((l) => l.trim());
    if (nonEmpty.length >= 2) {
      const lang = guessLang(buf);
      out.push("```" + lang);
      out.push(...buf);
      // During streaming at EOF → omit closing fence (partial block)
      if (!(isStreaming && atEnd)) out.push("```");
    } else {
      out.push(...buf);
    }
    buf = [];
    out.push(...trailing.reverse());
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // ── Handle existing fenced blocks (pass through unchanged) ──
    if (line.trim().startsWith("```")) {
      if (inFence) {
        inFence = false;
        out.push(line);
        continue;
      } else {
        // Opening fence — flush any accumulated unfenced code first
        if (buf.length > 0) flush(false);
        inFence = true;
        out.push(line);
        continue;
      }
    }
    if (inFence) {
      out.push(line);
      continue;
    }

    // ── Outside fences — detect code lines ──
    const blank = line.trim() === "";
    const code = !blank && isCodeLine(line);

    if (code) {
      buf.push(line);
    } else if (buf.length > 0) {
      // Non-code line while inside a detected code block.
      // Blank lines always continue an existing block.
      if (blank) {
        buf.push(line);
        continue;
      }
      // Lookahead: if more code follows within 2 lines, keep going
      // (handles docstrings, dict literals, comments inside code).
      let moreCode = false;
      for (let j = i + 1; j < Math.min(i + 3, lines.length); j++) {
        if (lines[j].trim() && isCodeLine(lines[j])) {
          moreCode = true;
          break;
        }
      }
      if (moreCode) {
        buf.push(line); // include non-code line in the code block
      } else {
        flush(false);
        out.push(line);
      }
    } else {
      out.push(line);
    }
  }

  if (buf.length > 0) flush(true);

  return out.join("\n");
}

export function Markdown({
  children,
  isStreaming = false,
}: MarkdownRendererProps) {
  const processed = useMemo(
    () => ensureCodeFences(children, isStreaming),
    [children, isStreaming],
  );

  return (
    <Streamdown
      isAnimating={isStreaming}
      shikiTheme={["github-light", "github-dark"]}
      components={COMPONENTS as any}
      controls={{
        table: true,
        code: true,
        mermaid: {
          download: true,
          copy: true,
          fullscreen: false,
          panZoom: false,
        },
      }}
    >
      {processed}
    </Streamdown>
  );
}

const COMPONENTS = {
  a: ({ children, href, ...props }: any) => {
    const handleClick = async (e: React.MouseEvent) => {
      e.preventDefault();
      if (href) {
        try {
          await openUrl(href);
        } catch (error) {
          console.error("Failed to open URL:", error);
        }
      }
    };

    return (
      <a
        href={href}
        className="text-gray-600 underline underline-offset-2 hover:text-gray-800 dark:text-gray-300 dark:hover:text-gray-100 cursor-pointer"
        onClick={handleClick}
        {...props}
      >
        {children}
      </a>
    );
  },
};
