import { expect, test } from "vitest";
import { invitationError } from "../supabase/functions/manage-users/invitation-error";

test("provider rate limits give actionable feedback", () => {
  for (const error of [{ status: 429 }, { code: "over_email_send_rate_limit" }]) {
    expect(invitationError(error)).toMatchObject({ status: 429, message: expect.stringContaining("verzendlimiet") });
  }
});

test("existing users and unconfirmed delivery have distinct results", () => {
  for (const code of ["email_exists", "user_already_exists"])
    expect(invitationError({ code }).status).toBe(409);
  expect(invitationError({ code: "email_address_not_authorized" }).status).toBe(422);
  expect(invitationError({ status: 500 }).status).toBe(502);
});
