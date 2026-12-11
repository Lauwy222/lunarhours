import { AuthApiError } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { requestPasswordRecovery } from "../src/auth/passwordRecovery";

describe("public password recovery", () => {
  const neutral = "Als dit e-mailadres bij een account hoort, ontvang je een herstellink.";

  it.each([
    [null, neutral],
    [new AuthApiError("Account missing", 404, "user_not_found"), neutral],
    [new AuthApiError("Rate limit", 429, "over_request_rate_limit"),
      "Er zijn te veel aanvragen. Probeer het later opnieuw."],
    [new AuthApiError("Unavailable", 503, "unexpected_failure"),
      "Wachtwoordherstel is tijdelijk niet beschikbaar. Probeer het later opnieuw."],
    [new AuthApiError("Network error", 0, undefined),
      "Wachtwoordherstel is tijdelijk niet beschikbaar. Probeer het later opnieuw."],
  ] as const)("returns safe feedback for result %#", async (error, message) => {
    const resetPasswordForEmail = vi.fn(async () => error ? { data: null, error } : { data: {}, error: null });
    expect(await requestPasswordRecovery({ resetPasswordForEmail }, " user@example.test ", "https://example.test")).toBe(message);
    expect(resetPasswordForEmail).toHaveBeenCalledWith("user@example.test", {
      redirectTo: "https://example.test/reset-password",
    });
  });
});
