export type Delivery = {
  id: string;
  email: string;
  token: string;
  starts: string;
  ends?: string;
  title: string;
  work: string;
  days: 0 | 1 | 7;
};
export const sender = "contact@lunarcustoms.com";
const safe = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
type Session = { id: string; starts: string; ends: string };
const zone = "Europe/Amsterdam";
const localDay = (iso: string) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date(iso));
const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zone,
  }).format(new Date(iso));

export function customerCopy(
  d: Pick<Delivery, "starts" | "ends" | "days" | "title" | "work">,
) {
  const pickup =
    d.ends && localDay(d.ends) !== localDay(d.starts) ? dateTime(d.ends) : null;
  const period = d.days === 7 ? "volgende week" : "morgen";
  return {
    subject:
      d.days === 0
        ? "Je afspraak bij Lunar Customs"
        : "Je afspraak bij Lunar Customs is " + period,
    label: "Afspraakherinnering",
    heading:
      d.days === 0
        ? "Je afspraak bij Lunar Customs"
        : "Hey, " + period + " is je afspraak!",
    when: dateTime(d.starts) + " uur",
    intro: pickup ? "Breng je auto op " : "We zien je op ",
    suffix: pickup
      ? " naar Lunar Customs in Berkel en Rodenrijs. Je kunt je auto ophalen op " +
        pickup +
        " uur."
      : " bij Lunar Customs in Berkel en Rodenrijs.",
    section: "Dit gaan we uitvoeren",
    title: d.title,
    work: d.work,
    details:
      "Nog iets aanpassen? Laat ons weten wat je wilt veranderen. We nemen contact met je op om de mogelijkheden te bespreken.",
    button: "Wijziging aanvragen",
    note: "Datum en tijd blijven staan. Een wijziging is pas definitief als wij die bevestigen. De link is persoonlijk en geldig tot je afspraak begint.",
  };
}
export function teamCopy(d: Pick<Session, "starts" | "ends">) {
  const end =
    localDay(d.starts) === localDay(d.ends)
      ? new Intl.DateTimeFormat("nl-NL", {
          timeZone: zone,
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(d.ends))
      : dateTime(d.ends);
  const when = dateTime(d.starts) + " tot " + end + " uur";
  return {
    subject: "Kun je helpen op " + dateTime(d.starts) + "?",
    label: "Teamplanning",
    heading: "Ben je beschikbaar?",
    when,
    intro: "We zoeken hulp op ",
    suffix: ".",
    section: "Jouw beschikbaarheid",
    title: "Kun je de hele shift of een deel ervan?",
    work: "Kies Aanwezig, Misschien of Afwezig in de agenda. Vul ook je begin- en eindtijd in als je kunt helpen.",
    details:
      "Heb je al gereageerd? Je kunt je tijden via dezelfde knop aanpassen.",
    button: "Beschikbaarheid doorgeven",
    note: "Log in met je eigen Lunar-account. De knop opent de afspraak in de agenda.",
  };
}
export function message(d: Delivery) {
  if (!/^[a-f0-9]{64}$/.test(d.token)) throw new Error("Invalid link");
  return renderMail(
    d,
    customerCopy(d),
    "https://hrs.lunarcustoms.com/afspraak#" + d.token,
  );
}
export function teamMessage(d: Session, email: string) {
  if (!/^[0-9a-f-]{36}$/.test(d.id)) throw new Error("Invalid shift");
  const link =
    "https://hrs.lunarcustoms.com/agenda?day=" +
    localDay(d.starts) +
    "&view=day&shift=" +
    d.id;
  return renderMail({ id: crypto.randomUUID(), email }, teamCopy(d), link);
}
export type PlatformMail = {
  id: string;
  email: string;
  title: string;
  changes: string[];
  version: string;
};
export function updateMessage(row: PlatformMail) {
  return renderMail(
    row,
    {
      subject: "Lunar Hours · " + row.title,
      label: "Teamportaal",
      heading: row.title,
      intro: "Hoi team, versie ",
      when: row.version,
      suffix: " staat live.",
      section: "Wat is er veranderd?",
      title: "",
      work: row.changes.map((line) => "• " + line).join("\n\n"),
      details: "In het portaal kun je ook eerdere updates teruglezen.",
      button: "Alle updates bekijken",
      note: "Je ontvangt deze mail als actief teamlid van Lunar Customs. Log in met je eigen account om de updates te bekijken.",
    },
    "https://hrs.lunarcustoms.com/updates",
  );
}
function renderMail(
  d: Pick<Delivery, "id" | "email">,
  copy: ReturnType<typeof customerCopy>,
  url: string,
) {
  if (!/^[-a-zA-Z0-9_.+]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(d.email))
    throw new Error("Invalid recipient");
  const { subject, when } = copy;
  const text = [
    copy.heading,
    copy.intro + when + copy.suffix,
    copy.section + "\n" + copy.title,
    copy.work,
    copy.details,
    copy.button,
    url,
    copy.note,
    "Team Lunar Customs",
  ]
    .filter(Boolean)
    .join("\n\n");
  const link = safe(url);
  const html = `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${safe(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#101014;color:#ffffff;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;">${safe(when)}. ${safe(copy.button)}.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#101014">
<tr><td align="center" style="padding:36px 14px;">
<!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;">
<tr><td style="padding:0 6px 24px;">
<table role="presentation" cellspacing="0" cellpadding="0"><tr>
<td width="47" valign="middle"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td align="center" bgcolor="#ffffff" width="36" height="36" style="border-radius:10px;font-size:24px;line-height:36px;color:#101014;">&#9680;</td></tr></table></td>
<td valign="middle" style="font-family:Arial,sans-serif;"><div style="font-size:19px;font-weight:800;letter-spacing:3px;color:#ffffff;line-height:24px;">LUNAR CUSTOMS</div><div style="font-size:10px;color:#b9b9c3;letter-spacing:2px;line-height:16px;">WERKPLAATS</div></td>
</tr></table></td></tr>
<tr><td bgcolor="#1b1b20" style="border:1px solid #34343b;border-radius:14px;overflow:hidden;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">
<tr><td bgcolor="#ffffff" height="4" style="font-size:0;line-height:4px;">&nbsp;</td></tr>
<tr><td style="padding:32px 28px 30px;">
<p style="margin:0 0 15px;font-size:10px;font-weight:700;letter-spacing:2px;color:#ffffff;">${safe(copy.label.toUpperCase())}</p>
<h1 style="margin:0 0 16px;font-family:Arial,sans-serif;font-size:30px;font-weight:700;line-height:36px;letter-spacing:-0.8px;color:#ffffff;">${safe(copy.heading)}</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:25px;color:#d0d0d7;">${safe(copy.intro)}<strong style="color:#ffffff;">${safe(when)}</strong>${safe(copy.suffix)}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #38383f;"><tr><td style="padding-top:20px;overflow-wrap:anywhere;">
<p style="margin:0 0 8px;font-size:11px;letter-spacing:1px;font-weight:700;color:#ffffff;">${safe(copy.section.toUpperCase())}</p>
<p style="margin:0 0 22px;font-size:15px;line-height:25px;color:#d0d0d7;"><strong style="color:#ffffff;">${safe(copy.title)}</strong>${copy.work ? "<br>" + safe(copy.work).replaceAll("\n", "<br>") : ""}</p>
</td></tr></table>
<p style="margin:0;font-size:15px;line-height:25px;color:#d0d0d7;">${safe(copy.details)}</p>
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0;"><tr><td bgcolor="#ffffff" style="border-radius:8px;mso-padding-alt:15px 24px;"><a href="${link}" style="display:inline-block;background-color:#ffffff;border:1px solid #ffffff;border-radius:8px;color:#101014;font-family:Arial,sans-serif;font-size:15px;font-weight:700;line-height:20px;padding:15px 24px;text-decoration:none;mso-padding-alt:0;">${safe(copy.button)} &nbsp;&#8594;</a></td></tr></table>
<p style="margin:0 0 24px;font-size:12px;line-height:20px;color:#b9b9c3;">Werkt de knop niet? <a href="${link}" style="color:#ffffff;text-decoration:underline;">Open de link rechtstreeks.</a></p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #38383f;"><tr><td style="padding-top:20px;"><p style="margin:0 0 7px;font-size:11px;letter-spacing:1px;font-weight:700;color:#ffffff;">GOED OM TE WETEN</p><p style="margin:0;font-size:13px;line-height:21px;color:#b9b9c3;">${safe(copy.note)}</p></td></tr></table>
</td></tr></table></td></tr>
<tr><td style="padding:24px 6px 0;color:#a6a6b0;font-size:12px;line-height:20px;">
<strong style="color:#ffffff;">Lunar Customs</strong><br>Berkel en Rodenrijs &nbsp;&middot;&nbsp; Werkplaats<br><a href="mailto:contact@lunarcustoms.com" style="color:#c4c4ce;text-decoration:underline;">contact@lunarcustoms.com</a><br><br>Heb je een vraag? Je kunt gewoon op deze e-mail antwoorden.
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
  return {
    from: { name: "Lunar Customs", address: sender },
    to: { address: d.email, name: "" },
    replyTo: sender,
    subject,
    text,
    html,
    messageId: "<" + d.id + "@lunarcustoms.com>",
  };
}
