/**
 * Dead defineEnterpriseOidcCompleteLabels must not be re-exported.
 */
import { expect, it } from "vitest";

import * as builders from "./label-builders";

it("exports the live label builders", () => {
  expect(typeof builders.defineEnterpriseLoginLabels).toBe("function");
  expect(typeof builders.defineEnterpriseSecurityLabels).toBe("function");
  expect(typeof builders.defineEnterprisePermissionOnboardingLabels).toBe("function");
});

it("does not re-export dead defineEnterpriseOidcCompleteLabels", () => {
  expect("defineEnterpriseOidcCompleteLabels" in builders).toBe(false);
});
