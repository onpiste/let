import { describe, expect, it } from "vitest";

import { pageUserTag } from "./page-user";

const user = {
  id: "1",
  email: "ada@example.com",
  name: "</script><script>alert(1)</script><!--",
  picture: null
};

describe("pageUserTag", () => {
  it("holds the user, and a name can't add markup", () => {
    const tag = pageUserTag(user);
    const text = tag.slice(tag.indexOf(">") + 1, tag.lastIndexOf("</script>"));
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual(user);
  });
});
