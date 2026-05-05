"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";

const categoryOptions = [
  { value: "install", label: "Install or launch" },
  { value: "auth", label: "Google sign-in" },
  { value: "entitlement", label: "Analytics code" },
  { value: "store", label: "Microsoft Store" },
  { value: "security", label: "Security report" },
  { value: "general", label: "General support" },
] as const;

type SubmitState = "idle" | "submitting" | "sent" | "error";

export function ContactSupportForm() {
  const [state, setState] = useState<SubmitState>("idle");
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    category: "general",
    subject: "",
    message: "",
    company: "",
  });

  const updateField = (field: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setState("submitting");
    setError("");

    const response = await fetch("/api/support", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setState("error");
      setError(payload.error || "Unable to send support request.");
      return;
    }

    setState("sent");
    setForm({
      name: "",
      email: "",
      category: "general",
      subject: "",
      message: "",
      company: "",
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm text-gray-300">
          Name
          <input
            value={form.name}
            onChange={(event) => updateField("name", event.target.value)}
            className="rounded-xl border border-white/15 bg-black/25 px-3 py-2.5 text-white outline-none placeholder:text-gray-600 focus:border-[#8fc6f2]/70"
            placeholder="Your name"
            maxLength={120}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm text-gray-300">
          Email
          <input
            type="email"
            required
            value={form.email}
            onChange={(event) => updateField("email", event.target.value)}
            className="rounded-xl border border-white/15 bg-black/25 px-3 py-2.5 text-white outline-none placeholder:text-gray-600 focus:border-[#8fc6f2]/70"
            placeholder="you@example.com"
            maxLength={240}
          />
        </label>
      </div>

      <label className="mt-4 flex flex-col gap-2 text-sm text-gray-300">
        Category
        <select
          value={form.category}
          onChange={(event) => updateField("category", event.target.value)}
          className="rounded-xl border border-white/15 bg-black/25 px-3 py-2.5 text-white outline-none focus:border-[#8fc6f2]/70"
        >
          {categoryOptions.map((option) => (
            <option key={option.value} value={option.value} className="bg-[#050a11]">
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-4 flex flex-col gap-2 text-sm text-gray-300">
        Subject
        <input
          required
          value={form.subject}
          onChange={(event) => updateField("subject", event.target.value)}
          className="rounded-xl border border-white/15 bg-black/25 px-3 py-2.5 text-white outline-none placeholder:text-gray-600 focus:border-[#8fc6f2]/70"
          placeholder="What do you need help with?"
          maxLength={180}
        />
      </label>

      <label className="mt-4 flex flex-col gap-2 text-sm text-gray-300">
        Message
        <textarea
          required
          value={form.message}
          onChange={(event) => updateField("message", event.target.value)}
          className="min-h-36 rounded-xl border border-white/15 bg-black/25 px-3 py-2.5 text-white outline-none placeholder:text-gray-600 focus:border-[#8fc6f2]/70"
          placeholder="Include device, app version, error text, and steps to reproduce."
          maxLength={4000}
        />
      </label>

      <label className="hidden">
        Company
        <input
          tabIndex={-1}
          autoComplete="off"
          value={form.company}
          onChange={(event) => updateField("company", event.target.value)}
        />
      </label>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={state === "submitting"}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#8fc6f2]/40 bg-[#223a52] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2b4a67] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {state === "submitting" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
          Send support request
        </button>
        {state === "sent" ? (
          <p className="text-sm text-emerald-200">
            Request received. Support can now manage it from the admin panel.
          </p>
        ) : null}
        {state === "error" ? (
          <p className="text-sm text-amber-200">{error}</p>
        ) : null}
      </div>
    </form>
  );
}
