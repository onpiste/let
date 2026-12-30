import { describe, expect, it } from "vitest";

import { emailPage } from "./page";
import { parseEmail } from "./parse";

const page = (html: string, images = false) => emailPage(html, images);

describe("emailPage", () => {
  it("drops everything that could run or submit", () => {
    const { html } = page(`<html><head><title>T-title</title>
      <meta http-equiv="refresh" content="0;url=https://evil.example">
      <base href="https://evil.example"><link rel="stylesheet" href="https://evil.example/a.css"></head>
      <body onload="steal()"><script>steal()</script><img src="x" onerror="steal()">
      <svg onload="steal()"></svg><iframe src="https://evil.example"></iframe>
      <form action="https://evil.example"><input name="password"></form>
      <a href="javascript:steal()">a</a><a href="data:text/html,steal">b</a><p>Hello</p></body></html>`);
    expect(html).not.toMatch(
      /steal|evil|<script|<iframe|<form|<input|<svg|T-title/
    );
    expect(html).toContain("<p>Hello</p>");
  });

  it("can't be escaped through a style element", () => {
    const { html } = page(
      "<style>p{}</style><script>steal()</script><style></sty</style><p>x</p>"
    );
    expect(html).not.toContain("steal");
  });

  it("keeps the layout the sender styled", () => {
    const { html } = page(
      '<style>.a{color:red}</style><table width="600" bgcolor="#eee"><tr><td class="a" style="padding:8px">Hi</td></tr></table>'
    );
    expect(html).toContain("<style>.a{color:red}</style>");
    expect(html).toContain('<table width="600" bgcolor="#eee">');
    expect(html).toContain('<td class="a" style="padding:8px">');
  });

  it("opens links outside the frame, without a referrer", () => {
    expect(
      page('<a href="https://a.example/?a=1&amp;b=2">Go</a>').html
    ).toContain(
      '<a href="https://a.example/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">'
    );
  });

  it("blocks remote images until asked", () => {
    const source = '<img src="http://a.example/x.png" alt="Logo">';
    const blocked = page(source);
    expect(blocked.imagesBlocked).toBe(true);
    expect(blocked.html).toContain("img-src data:;");
    const shown = page(source, true);
    expect(shown.imagesBlocked).toBe(false);
    expect(shown.html).toContain("img-src data: https:;");
    expect(shown.html).toContain('src="https://a.example/x.png"');
  });

  it("counts images set in CSS, and never keeps tracking pixels", () => {
    expect(
      page("<p style=\"background:url('https://a.example/x.png')\">x</p>")
        .imagesBlocked
    ).toBe(true);
    const pixel = page('<img src="https://a.example/o" width="1" height="1">');
    expect(pixel.imagesBlocked).toBe(false);
    expect(pixel.html).not.toContain("a.example");
  });
});

describe("the HTML kept from an email", () => {
  const message = (html: string) =>
    new TextEncoder().encode(
      [
        "From: a@example.com",
        "MIME-Version: 1.0",
        "Content-Type: multipart/related; boundary=b",
        "",
        "--b",
        "Content-Type: text/html",
        "",
        html,
        "--b",
        "Content-Type: image/png",
        "Content-ID: <logo@x>",
        "Content-Transfer-Encoding: base64",
        "",
        "iVBORw0KGgo=",
        "--b--",
        ""
      ].join("\r\n")
    );

  it("holds the pictures sent inside it", async () => {
    const { html } = await parseEmail(message('<img src="cid:logo@x">'));
    expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    const shown = page(html ?? "");
    expect(shown.html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(shown.imagesBlocked).toBe(false);
  });

  it("is left out when too large to store", async () => {
    const { html, body } = await parseEmail(
      message(`<p>${"a".repeat(1_600_000)}</p>`)
    );
    expect(html).toBeNull();
    expect(body).toHaveLength(1_600_000);
  });
});
