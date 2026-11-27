import { company } from "../lib/company";
import { quietOnInk } from "../lib/styles";

// Set on the ink surface.
export function ContactDetails({ className = "" }: { className?: string }) {
  return (
    <dl className={`divide-y divide-rule-dark border-y border-rule-dark ${className}`}>
      <Row label="Puhelin">
        <a href={company.phoneHref} className={`${quietOnInk} tabular-nums`}>
          {company.phone}
        </a>
      </Row>
      <Row label="Sähköposti">
        <a href={company.emailHref} className={quietOnInk}>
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
    <div className="grid grid-cols-[104px_1fr] gap-4 py-4 sm:grid-cols-[176px_1fr]">
      <dt className="text-small leading-[1.75rem] text-mist-dim">{label}</dt>
      <dd className="text-white">{children}</dd>
    </div>
  );
}
