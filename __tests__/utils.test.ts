/**
 * lib/utils.ts: toSafeHref decides which hrefs from synced Markdown documents become links in the
 * spec explorer's reader. Anything that could run code or leave the site under a disguise must
 * come back null, so the reader draws plain text instead.
 */
import { describe, expect, it } from "vitest";
import { isInternalHref, toSafeHref } from "@/lib/utils";

describe("toSafeHref", () => {
  it("keeps in-page, site-relative and document-relative links", () => {
    expect(toSafeHref("#install")).toBe("#install");
    expect(toSafeHref("/spec-explorer?doc=readme")).toBe("/spec-explorer?doc=readme");
    expect(toSafeHref("./OPERATOR_RUNBOOK.md")).toBe("./OPERATOR_RUNBOOK.md");
    expect(toSafeHref("../docs/x.md")).toBe("../docs/x.md");
  });

  it("keeps web, mail and phone links", () => {
    expect(toSafeHref("https://github.com/Dicklesworthstone/mcp_agent_mail_rust")).toBe(
      "https://github.com/Dicklesworthstone/mcp_agent_mail_rust",
    );
    expect(toSafeHref("http://127.0.0.1:8765/mail")).toBe("http://127.0.0.1:8765/mail");
    expect(toSafeHref("mailto:someone@example.com")).toBe("mailto:someone@example.com");
    expect(toSafeHref("tel:+15555550100")).toBe("tel:+15555550100");
  });

  it("drops script, data and other schemes, whatever their case or padding", () => {
    for (const href of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "  javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "blob:https://example.com/x",
    ]) {
      expect(toSafeHref(href), href).toBeNull();
    }
  });

  it("drops protocol-relative and empty links", () => {
    expect(toSafeHref("//evil.example/x")).toBeNull();
    expect(toSafeHref("")).toBeNull();
    expect(toSafeHref("   ")).toBeNull();
  });

  it("treats only single-slash paths as internal", () => {
    expect(isInternalHref("/glossary")).toBe(true);
    expect(isInternalHref("//evil.example")).toBe(false);
    expect(isInternalHref("https://mcpagentmail.com")).toBe(false);
  });
});
