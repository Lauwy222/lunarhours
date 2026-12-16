import type { customerCopy } from "../../supabase/functions/booking-services/mail";
import "./mail-preview.css";

// Render the same copy as the e-mail with local CSS, without a token or clickable links.
export function MailPreview({
  copy: c,
}: {
  copy: ReturnType<typeof customerCopy>;
}) {
  return (
    <section className="mail-example" aria-label="E-mailvoorbeeld">
      <div className="mail-caption">
        <strong>{c.subject}</strong>
        <small>
          Voorbeeld zonder actieve links. Er wordt geen e-mail verzonden.
        </small>
      </div>
      <div className="mail-canvas">
        <div className="mail-paper">
          <div className="mail-brand">
            <span aria-hidden="true">◐</span>
            <div>
              LUNAR CUSTOMS<small>WERKPLAATS</small>
            </div>
          </div>
          <div className="mail-body">
            <div className="mail-kicker">{c.label}</div>
            <div className="mail-heading">{c.heading}</div>
            <div>
              {c.intro}
              <strong>{c.when}</strong>
              {c.suffix}
            </div>
            <div className="mail-divider">
              <div className="mail-kicker">{c.section}</div>
              <strong>{c.title}</strong>
              {c.work && <div className="mail-work">{c.work}</div>}
            </div>
            <div>{c.details}</div>
            <span className="mail-cta">{c.button} &nbsp;→</span>
            <small>
              Werkt de knop niet? <u>Open de link rechtstreeks.</u>
            </small>
            <div className="mail-divider">
              <div className="mail-kicker">Goed om te weten</div>
              <small>{c.note}</small>
            </div>
          </div>
          <div className="mail-foot">
            <strong>Lunar Customs</strong>
            <br />
            Berkel en Rodenrijs · Werkplaats
            <br />
            <u>contact@lunarcustoms.com</u>
            <br />
            <br />
            Heb je een vraag? Je kunt gewoon op deze e-mail antwoorden.
          </div>
        </div>
      </div>
    </section>
  );
}
