import { NextResponse } from "next/server";
import { company } from "../../../lib/company";

export const runtime = "nodejs";

const contactRecipient = process.env.CONTACT_TO_EMAIL?.trim() || company.email;
const fallback = `Soita numeroon ${company.phone} tai lähetä sähköpostia osoitteeseen ${company.email}.`;
const resendApiKey = process.env.RESEND_API_KEY?.trim();
const contactSender = process.env.CONTACT_FROM_EMAIL?.trim();

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const body = raw as Record<string, unknown>;
  const name = clean(body.name, 200);
  const message = clean(body.message, 5000);
  const email = clean(body.email, 200);
  const phone = clean(body.phone, 50);
  const topic = clean(body.topic, 100).replace(/\s+/g, " ") || "Ei valittu";
  const callback = body.callback === true;

  if (!name || !message || (!email && !phone)) {
    return NextResponse.json(
      { error: "Nimi, viesti ja sähköposti tai puhelin vaaditaan." },
      { status: 400 }
    );
  }

  if (callback && !phone) {
    return NextResponse.json(
      { error: "Anna puhelinnumero, jotta voimme soittaa sinulle." },
      { status: 400 }
    );
  }

  if (!resendApiKey || !contactSender) {
    console.error("[contact] Email delivery is not configured.", {
      hasResendApiKey: Boolean(resendApiKey),
      hasContactSender: Boolean(contactSender),
      contactRecipient
    });

    return NextResponse.json(
      { error: `Lomake ei ole juuri nyt käytössä. ${fallback}` },
      { status: 503 }
    );
  }

  const callbackText = callback ? "Kyllä" : "Ei";
  const submittedAt = new Date().toLocaleString("fi-FI", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Helsinki"
  });

  const text = [
    "Uusi yhteydenotto JOB Future Oy:n verkkosivuilta",
    "",
    `Nimi: ${name}`,
    `Sähköposti: ${email || "-"}`,
    `Puhelin: ${phone || "-"}`,
    `Aihe: ${topic}`,
    `Soittopyyntö: ${callbackText}`,
    `Aika: ${submittedAt}`,
    "",
    "Viesti:",
    message
  ].join("\n");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
      "User-Agent": "jobfuture-contact-form"
    },
    body: JSON.stringify({
      from: contactSender,
      to: [contactRecipient],
      reply_to: email || undefined,
      subject: `Uusi yhteydenotto: ${topic}`,
      text,
      html: buildContactEmailHtml({
        name,
        email,
        phone,
        topic,
        callbackText,
        submittedAt,
        message
      })
    })
  });

  if (!response.ok) {
    console.error("[contact] Email delivery failed.", {
      status: response.status,
      body: await response.text()
    });

    return NextResponse.json(
      { error: `Viestin lähetys epäonnistui. ${fallback}` },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true });
}

function buildContactEmailHtml({
  name,
  email,
  phone,
  topic,
  callbackText,
  submittedAt,
  message
}: {
  name: string;
  email?: string;
  phone?: string;
  topic: string;
  callbackText: string;
  submittedAt: string;
  message: string;
}) {
  const rows = [
    ["Nimi", name],
    ["Sähköposti", email || "-"],
    ["Puhelin", phone || "-"],
    ["Aihe", topic],
    ["Soittopyyntö", callbackText],
    ["Aika", submittedAt]
  ];

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.55;color:#111a1c">
      <h1 style="font-size:20px;margin:0 0 18px">Uusi yhteydenotto JOB Future Oy:n verkkosivuilta</h1>
      <table style="border-collapse:collapse;margin-bottom:22px">
        <tbody>
          ${rows
            .map(
              ([label, value]) => `
                <tr>
                  <th style="text-align:left;padding:6px 18px 6px 0;color:#0f697c">${escapeHtml(label)}</th>
                  <td style="padding:6px 0">${escapeHtml(value)}</td>
                </tr>
              `
            )
            .join("")}
        </tbody>
      </table>
      <h2 style="font-size:15px;margin:0 0 8px">Viesti</h2>
      <div style="white-space:pre-wrap;border-left:3px solid #0f697c;padding-left:14px">
        ${escapeHtml(message)}
      </div>
    </div>
  `;
}

function clean(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
