import { expect, it } from "vitest";
import {
  invitationFailure,
  invitationUrl,
} from "../supabase/functions/manage-users/invitation";

it("only creates private invitation links for the intended unclaimed account", () => {
  const email = "example@example.test",
    token = "a".repeat(56);
  const props = { verification_type: "invite", hashed_token: token };
  expect(
    invitationUrl(email, { email }, { verification_type: "invite" }),
  ).toBeNull();
  expect(
    invitationUrl(email, { email }, { ...props, hashed_token: [token] }),
  ).toBeNull();
  expect(invitationUrl(email, { email }, props)).toBe(
    "https://hrs.lunarcustoms.com/uitnodiging#" + token,
  );
  expect(
    invitationUrl(email, { email: "other@example.test" }, props),
  ).toBeNull();
  expect(
    invitationUrl(email, { email, last_sign_in_at: "today" }, props),
  ).toBeNull();
  expect(
    invitationUrl(email, { email, email_confirmed_at: "today" }, props),
  ).toBeNull();
  expect(
    invitationUrl(
      email,
      { email },
      { ...props, verification_type: "recovery" },
    ),
  ).toBeNull();
});

it("keeps mail errors separate from duplicate accounts and hides provider details", () => {
  const failed = invitationFailure({
    status: 500,
    code: "unexpected_failure",
    message: "Error sending invite email: private-diagnostic",
  });
  expect(failed.status).toBe(502);
  expect(failed.message).toContain("SMTP");
  expect(failed.message).not.toContain("private-diagnostic");
  expect(invitationFailure({ code: "email_exists" }).status).toBe(409);
  expect(invitationFailure({ code: "user_already_exists" }).status).toBe(409);
});

it("recognizes invalid addresses, rate limits and unconfirmed failures", () => {
  expect(invitationFailure({ code: "email_address_invalid" }).status).toBe(400);
  expect(invitationFailure({ status: 429 }).status).toBe(429);
  expect(invitationFailure({ code: "over_email_send_rate_limit" }).status).toBe(
    429,
  );
  expect(invitationFailure(null).message).toContain("Uitnodigingslink maken");
  expect(
    invitationFailure({ status: 500, message: "Error sending invite mail" })
      .message,
  ).toContain("SMTP");
  expect(
    invitationFailure({ status: 500, message: "private data" }, "link").message,
  ).toContain("Geen uitnodigingslink");
  expect(invitationFailure(null, "link").message).not.toContain("e-mail");
  expect(
    invitationFailure({ status: 500, message: "Database error" }).message,
  ).not.toContain("SMTP");
});
