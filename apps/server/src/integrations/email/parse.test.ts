import { describe, expect, it } from "vitest";

import { parseEmail } from "./parse";

const HTML = `<!DOCTYPE html>
<html><head><title>Newsletter</title><style>p{color:red}</style></head>
<body>
  <div style="display:none">Preview&zwnj;&nbsp;&#847;</div>
  <!--[if mso]><p>Outlook only</p><![endif]-->
  <h1>Your order</h1>
  <table><tr><td>Total</td><td>$12&#46;00</td></tr></table>
  <p>Hi Ann&rsquo;s
     team &mdash; you&#8217;re   in.</p>
  <ul><li>One</li><li>Two</li></ul>
  <a href="https://example.com/verify?a=1&amp;b=2">Confirm</a>
  <a href="javascript:alert(1)">Bad</a>
  <img src="x.png" alt="Logo">
</body></html>`;

const HEAD = "From: A <a@example.com>\r\nSubject: Hi\r\nMIME-Version: 1.0\r\n";

async function bodyOf(message: string) {
  return (await parseEmail(new TextEncoder().encode(HEAD + message))).body;
}

const htmlOnly = (html: string) =>
  bodyOf(`Content-Type: text/html; charset=utf-8\r\n\r\n${html}`);

const both = (plain: string, html: string) =>
  bodyOf(
    [
      "Content-Type: multipart/alternative; boundary=b",
      "",
      "--b",
      "Content-Type: text/plain; charset=utf-8",
      "",
      plain,
      "--b",
      "Content-Type: text/html; charset=utf-8",
      "",
      html,
      "--b--",
      ""
    ].join("\r\n")
  );

describe("parseEmail body", () => {
  it("reads an HTML email as clean text with its links listed", async () => {
    const body = await htmlOnly(HTML);
    expect(body).toMatchInlineSnapshot(`
      "Your order

      Total $12.00

      Hi Ann’s team — you’re in.

       * One
       * Two

      Confirm [1] Bad

      Links:
      [1] https://example.com/verify?a=1&b=2"
    `);
  });

  it("keeps the sender's plain text when it is the real message", async () => {
    const plain = "Hi,\r\n\r\n  indented\r\nBye";
    expect(await both(plain, "<p>Hi,</p><p>indented</p><p>Bye</p>")).toBe(
      "Hi,\n\n  indented\nBye"
    );
  });

  it("uses the HTML when the plain text is only a stub", async () => {
    const body = await both("View in browser", HTML);
    expect(body).toContain("Hi Ann’s team — you’re in.");
  });

  it("is empty for an email with only an image", async () => {
    expect(await htmlOnly('<img src="x.png" alt="Logo">')).toBe("");
  });
});
