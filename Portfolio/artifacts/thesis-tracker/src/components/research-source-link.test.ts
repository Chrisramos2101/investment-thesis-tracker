import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseResearchUrl } from "@workspace/api-zod/research-url";
import { ResearchSourceLink } from "./research-source-link";

const unsafe = [
  "javascript:alert(1)", "JaVaScRiPt:alert(1)", " \tjavascript:alert(1)\n",
  "java\tscript:alert(1)", "java\nscript:alert(1)", "java script:alert(1)",
  "data:text/html,test", "vbscript:msgbox(1)", "file:///etc/passwd",
  "ftp://example.com", "mailto:research@example.com", "//example.com",
  "/relative", "https://", "https://exa mple.com", "https://example.com/\npath",
];

for (const value of unsafe) {
  test(`reject unsafe URL and render no link: ${JSON.stringify(value)}`, () => {
    assert.equal(parseResearchUrl(value).success, false);
    const html = renderToStaticMarkup(createElement(ResearchSourceLink, { sourceUrl: value }, "Evidence"));
    assert.equal(html, "Evidence");
  });
}

for (const value of ["https://example.com", "http://example.com", "HTTPS://example.com/research"]) {
  test(`accept and render safe external URL: ${value}`, () => {
    assert.equal(parseResearchUrl(value).success, true);
    const html = renderToStaticMarkup(createElement(ResearchSourceLink, { sourceUrl: value }, "Evidence"));
    assert.ok(html.includes(`href="${value}"`));
    assert.ok(html.includes('target="_blank"'));
    assert.ok(html.includes('rel="noopener noreferrer"'));
  });
}

for (const value of ["", "   ", null, undefined]) {
  test(`optional URL is accepted without a link: ${JSON.stringify(value)}`, () => {
    assert.deepEqual(parseResearchUrl(value), { success: true, url: null });
    assert.equal(renderToStaticMarkup(createElement(ResearchSourceLink, { sourceUrl: value }, "Evidence")), "Evidence");
  });
}
