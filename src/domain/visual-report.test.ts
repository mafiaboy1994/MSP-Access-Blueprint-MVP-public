import { describe, expect, it } from "vitest";
import { createBlankBlueprint } from "./blueprint-profiles";
import { buildAccessReview } from "./report";
import { freshSample } from "./sample";
import { createTeamBasedBlueprint } from "./team-based-profile";
import { accessReviewHtml } from "./visual-report";

describe("visual access review export", () => {
  it("shows the selected customer's policy, nesting and in-scope roles", () => {
    const blueprint = createTeamBasedBlueprint();
    const scope = blueprint.customerProfiles!.find(({ id }) => id === "customer-team-secure-core")!;
    const exportHtml = accessReviewHtml(buildAccessReview(blueprint, scope));

    expect(exportHtml).toContain("Example customer · Secure · Core");
    expect(exportHtml).toContain("UK Security Check (SC)");
    expect(exportHtml).toMatch(/PIM-Service-Desk-Reader[\s\S]*Bundle-Service-Desk-Reader[\s\S]*GDAP-Directory-Readers/);
    expect(exportHtml).toContain("Support Request Contributor");
    expect(exportHtml).toContain("Verify nested GDAP access");
    expect(exportHtml).not.toContain("Microsoft Sentinel Responder");
    expect(exportHtml).not.toContain("Service Desk · Reader · Standard");
  });

  it("escapes imported text and produces a standalone report without external resources", () => {
    const blueprint = freshSample();
    const scope = blueprint.customerProfiles![0];
    scope.name = "<script>alert('test')</script>";
    scope.description = '<img src="https://example.invalid" onerror="alert(1)">';
    blueprint.personas[0].name = "Support & Review";
    const exportHtml = accessReviewHtml(buildAccessReview(blueprint, scope));

    expect(exportHtml).toContain("&lt;script&gt;alert(&#39;test&#39;)&lt;/script&gt;");
    expect(exportHtml).toContain("&lt;img src=&quot;https://example.invalid&quot;");
    expect(exportHtml).toContain("Support &amp; Review");
    expect(exportHtml).toContain("default-src 'none'");
    expect(exportHtml).toContain("@media print");
    expect(exportHtml).not.toMatch(/<script\b|<img\b|<link\b/);
  });

  it("renders a useful empty overview for a blank blueprint", () => {
    const exportHtml = accessReviewHtml(buildAccessReview(createBlankBlueprint()));

    expect(exportHtml).toContain("Base blueprint");
    expect(exportHtml).toContain("No personas in this scope.");
    expect(exportHtml).toContain("Blueprint · No personas yet");
    expect(exportHtml).not.toContain("Example access paths");
  });
});
