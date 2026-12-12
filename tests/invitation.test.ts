import { expect, it } from "vitest";
import { invitationFailure } from "../supabase/functions/manage-users/invitation";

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
  expect(invitationFailure(null).message).toContain("Auth-logboeken");
  expect(
    invitationFailure({ status: 500, message: "Database error" }).message,
  ).not.toContain("SMTP");
});
