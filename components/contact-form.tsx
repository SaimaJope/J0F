"use client";

import { useEffect, useRef, useState } from "react";
import { company } from "../lib/company";
import { buttonPrimary } from "../lib/styles";

type Status = "idle" | "sending" | "ok" | "error";
type Invalid = "required" | "contact" | "phone" | null;

const topics = [
  { value: "kuntotutkimus", label: "Sähkölaitteiston kuntotutkimus" },
  { value: "kaapelitutkaus", label: "Kaapelitutkaus" },
  { value: "tarvikkeet", label: "LVI- tai sähkötarvikkeet" },
  { value: "lampopumppu", label: "Ilmalämpöpumppu tai jäähdytyslaite" },
  { value: "konsultointi", label: "Sähkö- tai telejärjestelmien konsultointi" },
  { value: "korjaus-asennus", label: "Korjaus- tai asennustyö" },
  { value: "suunnittelu", label: "Pienimuotoinen suunnittelu" },
  { value: "muu", label: "Muu" }
] as const;

export type ContactTopic = (typeof topics)[number]["value"];

const fallback = `Voit myös soittaa numeroon ${company.phone} tai lähettää sähköpostia osoitteeseen ${company.email}.`;

const fieldClass =
  "block min-h-12 w-full rounded border border-line-strong bg-white px-3 py-2.5 text-[16px] text-ink focus:border-brand focus:outline focus:outline-2 focus:outline-offset-0 focus:outline-brand";

const errorId = "contact-form-error";

export function ContactForm({ defaultTopic }: { defaultTopic?: ContactTopic }) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<Invalid>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmationRef = useRef<HTMLHeadingElement>(null);
  const wasSent = useRef(false);

  // Keep keyboard and screen reader focus with the content that replaced the
  // form, and return it to the first field when the form is opened again.
  useEffect(() => {
    if (status === "ok") {
      wasSent.current = true;
      confirmationRef.current?.focus();
    } else if (status === "idle" && wasSent.current) {
      wasSent.current = false;
      field(formRef.current, "name")?.focus();
    }
  }, [status]);

  function fail(message: string, reason: Invalid, focusName?: string) {
    setStatus("error");
    setError(message);
    setInvalid(reason);
    if (focusName) field(formRef.current, focusName)?.focus();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const topicValue = String(formData.get("topic") ?? "");

    const payload = {
      name: String(formData.get("name") ?? "").trim(),
      email: String(formData.get("email") ?? "").trim(),
      phone: String(formData.get("phone") ?? "").trim(),
      topic: topics.find((topic) => topic.value === topicValue)?.label ?? "",
      message: String(formData.get("message") ?? "").trim(),
      callback: formData.get("callback") === "on"
    };

    if (!payload.name || !payload.message) {
      fail("Anna nimi ja viesti.", "required", payload.name ? "message" : "name");
      return;
    }
    if (!payload.email && !payload.phone) {
      fail("Anna sähköposti tai puhelinnumero, jotta voimme vastata.", "contact", "email");
      return;
    }
    if (payload.callback && !payload.phone) {
      fail("Anna puhelinnumero, jotta voimme soittaa sinulle.", "phone", "phone");
      return;
    }

    setStatus("sending");
    setError(null);
    setInvalid(null);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const result = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        fail(result?.error ?? `Viestin lähetys epäonnistui. ${fallback}`, null);
        return;
      }

      form.reset();
      setStatus("ok");
    } catch {
      fail(
        `Viestin lähetys epäonnistui. Tarkista verkkoyhteys ja yritä uudelleen. ${fallback}`,
        null
      );
    }
  }

  if (status === "ok") {
    return (
      <div role="status">
        <h3 ref={confirmationRef} tabIndex={-1} className="text-[22px] focus:outline-none">
          Kiitos, viesti on lähetetty.
        </h3>
        <p className="mt-2 text-ink-muted">Otamme sinuun yhteyttä.</p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="mt-5 font-medium text-brand underline decoration-brand/40 underline-offset-4 hover:text-brand-dark"
        >
          Lähetä toinen viesti
        </button>
      </div>
    );
  }

  const contactInvalid = invalid === "contact";
  const phoneInvalid = invalid === "contact" || invalid === "phone";

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
      <Field label="Nimi" required>
        <input
          name="name"
          type="text"
          required
          autoComplete="name"
          aria-invalid={invalid === "required" || undefined}
          aria-describedby={invalid === "required" ? errorId : undefined}
          className={fieldClass}
        />
      </Field>

      <Field label="Aihe">
        <select name="topic" defaultValue={defaultTopic ?? ""} className={fieldClass}>
          <option value="">Valitse aihe</option>
          {topics.map((topic) => (
            <option key={topic.value} value={topic.value}>
              {topic.label}
            </option>
          ))}
        </select>
      </Field>

      <fieldset>
        <legend className="text-[15px] text-ink-muted">
          Anna sähköposti tai puhelinnumero, jotta voimme vastata.
        </legend>
        <div className="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Sähköposti">
            <input
              name="email"
              type="email"
              autoComplete="email"
              aria-invalid={contactInvalid || undefined}
              aria-describedby={contactInvalid ? errorId : undefined}
              className={fieldClass}
            />
          </Field>
          <Field label="Puhelin">
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              aria-invalid={phoneInvalid || undefined}
              aria-describedby={phoneInvalid ? errorId : undefined}
              className={fieldClass}
            />
          </Field>
        </div>
      </fieldset>

      <Field label="Viesti" required hint="Kerro lyhyesti kohteesta ja siitä, mitä tarvitset.">
        <textarea
          name="message"
          required
          rows={6}
          aria-invalid={invalid === "required" || undefined}
          aria-describedby={invalid === "required" ? errorId : undefined}
          className={fieldClass}
        />
      </Field>

      <label className="flex items-center gap-3 text-[16px]">
        <input name="callback" type="checkbox" className="h-[18px] w-[18px] accent-brand" />
        Toivon, että minulle soitetaan.
      </label>

      {status === "error" && error && (
        <p
          id={errorId}
          role="alert"
          className="rounded border border-danger bg-danger-tint px-4 py-3 text-[16px] text-danger"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        aria-disabled={status === "sending"}
        className={`${buttonPrimary} w-full sm:w-auto`}
      >
        {status === "sending" ? "Lähetetään…" : "Lähetä viesti"}
      </button>
    </form>
  );
}

function field(form: HTMLFormElement | null, name: string) {
  return form?.elements.namedItem(name) as HTMLElement | null;
}

function Field({
  label,
  required,
  hint,
  children
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-[15px] font-medium text-ink">
        {label}
        {required && <span className="font-normal text-ink-muted"> (pakollinen)</span>}
      </span>
      {hint && <span className="mt-0.5 block text-[15px] text-ink-muted">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}
