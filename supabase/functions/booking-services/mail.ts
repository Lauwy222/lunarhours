export type Delivery = {
  id: string;
  email: string;
  token: string;
  starts: string;
  title: string;
  work: string;
  days: 1 | 7;
};
export const sender = "contact@lunarcustoms.com";
const safe = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function message(d: Delivery) {
  if (
    !/^[a-f0-9]{64}$/.test(d.token) ||
    !/^[-a-zA-Z0-9_.+]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(d.email)
  )
    throw new Error("Invalid recipient");
  const when = new Intl.DateTimeFormat("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  }).format(new Date(d.starts));
  const period = d.days === 7 ? "volgende week" : "morgen";
  const subject = "Je afspraak bij Lunar Customs is " + period;
  const greeting = "Hey, " + period + " is je afspraak bij Lunar Customs!";
  const work = [d.title, d.work].filter(Boolean).join("\n");
  const link = "https://hrs.lunarcustoms.com/afspraak#" + d.token;
  const details =
    "Nog iets aanpassen? Geef je wijziging via de link door. Datum en tijd blijven staan. Je aanvraag is definitief zodra wij die hebben bevestigd.";
  const text = [
    greeting,
    when + " uur",
    "Dit gaan we uitvoeren\n" + work,
    details,
    link,
    "Tot dan!\nTeam Lunar Customs",
  ].join("\n\n");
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
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;">${safe(when)} uur. Bekijk de werkzaamheden en geef eventuele wijzigingen door.</div>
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
<p style="margin:0 0 15px;font-size:10px;font-weight:700;letter-spacing:2px;color:#ffffff;">AFSPRAAKHERINNERING</p>
<h1 style="margin:0 0 16px;font-family:Arial,sans-serif;font-size:30px;font-weight:700;line-height:36px;letter-spacing:-0.8px;color:#ffffff;">Hey, ${period} is je afspraak!</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:25px;color:#d0d0d7;">We zien je op <strong style="color:#ffffff;">${safe(when)} uur</strong> bij Lunar Customs in Berkel en Rodenrijs.</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #38383f;"><tr><td style="padding-top:20px;overflow-wrap:anywhere;">
<p style="margin:0 0 8px;font-size:11px;letter-spacing:1px;font-weight:700;color:#ffffff;">DIT GAAN WE UITVOEREN</p>
<p style="margin:0 0 22px;font-size:15px;line-height:25px;color:#d0d0d7;"><strong style="color:#ffffff;">${safe(d.title)}</strong>${d.work ? "<br>" + safe(d.work).replaceAll("\n", "<br>") : ""}</p>
</td></tr></table>
<p style="margin:0;font-size:15px;line-height:25px;color:#d0d0d7;">Nog iets aanpassen? Laat ons weten wat je wilt veranderen. We nemen contact met je op om de mogelijkheden te bespreken.</p>
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0;"><tr><td bgcolor="#ffffff" style="border-radius:8px;mso-padding-alt:15px 24px;"><a href="${link}" style="display:inline-block;background-color:#ffffff;border:1px solid #ffffff;border-radius:8px;color:#101014;font-family:Arial,sans-serif;font-size:15px;font-weight:700;line-height:20px;padding:15px 24px;text-decoration:none;mso-padding-alt:0;">Wijziging aanvragen &nbsp;&#8594;</a></td></tr></table>
<p style="margin:0 0 24px;font-size:12px;line-height:20px;color:#b9b9c3;">Werkt de knop niet? <a href="${link}" style="color:#ffffff;text-decoration:underline;">Open de link rechtstreeks.</a></p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #38383f;"><tr><td style="padding-top:20px;"><p style="margin:0 0 7px;font-size:11px;letter-spacing:1px;font-weight:700;color:#ffffff;">GOED OM TE WETEN</p><p style="margin:0;font-size:13px;line-height:21px;color:#b9b9c3;">Datum en tijd blijven staan. Een wijziging is pas definitief als wij die bevestigen. De link is persoonlijk en geldig tot je afspraak begint.</p></td></tr></table>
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
