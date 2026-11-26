import { company } from "../lib/company";

export function ContactDetails({ className = "" }: { className?: string }) {
  return (
    <dl className={`divide-y divide-line border-y border-line text-[16px] ${className}`}>
      <Row label="Puhelin">
        <a href={company.phoneHref} className="font-semibold tabular-nums text-brand hover:text-brand-dark">
          {company.phone}
        </a>
      </Row>
      <Row label="Sähköposti">
        <a href={company.emailHref} className="font-semibold text-brand hover:text-brand-dark">
          {company.email}
        </a>
      </Row>
      <Row label="Osoite">
        {company.street}
        <br />
        {company.postal}
      </Row>
      <Row label="Y-tunnus">
        <span className="tabular-nums">{company.businessId}</span>
      </Row>
    </dl>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_1fr] gap-3 py-3.5 sm:grid-cols-[110px_1fr] sm:gap-4">
      <dt className="text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
