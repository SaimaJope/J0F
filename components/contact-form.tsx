"use client";

import { useEffect, useRef, useState } from "react";
import { company } from "../lib/company";
import { buttonOnInk, linkOnInk } from "../lib/styles";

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

// Window event a "Pyydä tarjous" shortcut sends with a topic value as its
// detail. The form preselects the topic, brings itself into view and takes
// focus, and cancels the event to say it has done so.
export const quoteEvent = "jobfuture:quote";

const fallback = `Voit myös soittaa numeroon ${company.phone} tai lähettää sähköpostia osoitteeseen ${company.email}.`;

// Set on the ink surface: a tonal plate with a single edge along the bottom.
const fieldClass =
  "block min-h-[52px] w-full border-0 border-b border-rule-field bg-ink-800 px-4 py-3 text-[1.0625rem] leading-[1.6] text-white transition-colors duration-quick hover:border-mist focus:border-brand-light focus-visible:outline-offset-0 aria-[invalid=true]:border-danger-light";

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

  useEffect(() => {
    function takeTopic(event: Event) {
      const form = formRef.current;
      if (!form) return;
      const topic = (event as CustomEvent<unknown>).detail;
      const select = field(form, "topic") as HTMLSelectElement | null;
      if (!select) return;
      if (topics.some((item) => item.value === topic)) select.value = String(topic);
      event.preventDefault();

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Focus first: anything around the form settles before the scroll
      // target is measured.
      select.focus({ preventScroll: true });
      form.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }

    window.addEventListener(quoteEvent, takeTopic);
    return () => window.removeEventListener(quoteEvent, takeTopic);
  }, []);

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
      <div role="status" className="border-t border-rule-dark pt-8">
        <h3 ref={confirmationRef} tabIndex={-1} className="text-figure text-white focus:outline-none">
          Kiitos, viesti on lähetetty.
        </h3>
        <p className="mt-4 text-mist">Otamme sinuun yhteyttä.</p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="group mt-10 inline-flex min-h-11 items-center"
        >
          <span className={linkOnInk}>Lähetä toinen viesti</span>
        </button>
      </div>
    );
  }

  const contactInvalid = invalid === "contact";
  const phoneInvalid = invalid === "contact" || invalid === "phone";

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="scroll-mt-6 space-y-7">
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
        <select name="topic" defaultValue={defaultTopic ?? ""} className={`${fieldClass} select-chevron`}>
          <option value="">Valitse aihe</option>
          {topics.map((topic) => (
            <option key={topic.value} value={topic.value}>
              {topic.label}
            </option>
          ))}
        </select>
      </Field>

      <fieldset>
        <legend className="text-small text-mist-dim">
          Anna sähköposti tai puhelinnumero, jotta voimme vastata.
        </legend>
        <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-7 sm:grid-cols-2">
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
          className={`${fieldClass} min-h-[168px] resize-y`}
        />
      </Field>

      <label className="flex min-h-11 cursor-pointer items-center gap-3.5 text-mist hover:text-white">
        <input name="callback" type="checkbox" className="checkbox" />
        Toivon, että minulle soitetaan.
      </label>

      {status === "error" && error && (
        <p
          id={errorId}
          role="alert"
          className="border-l-2 border-danger-light py-0.5 pl-4 text-danger-light"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        aria-disabled={status === "sending"}
        className={`${buttonOnInk} send-button w-full sm:w-auto sm:min-w-[200px]`}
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
      <span className="block text-small font-medium text-white">
        {label}
        {required && <span className="font-normal text-mist-dim"> (pakollinen)</span>}
      </span>
      {hint && <span className="mt-0.5 block text-small text-mist-dim">{hint}</span>}
      <span className="mt-2.5 block">{children}</span>
    </label>
  );
}
