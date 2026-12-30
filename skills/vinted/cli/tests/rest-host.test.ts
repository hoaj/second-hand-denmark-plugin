// rest.host (added in this skill's runtime): an Operation may name another host on the site's own domain, never one off it.
import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { buildRequest } from "../src/runtime/call";
import { ContractError } from "../src/runtime/envelope";
import { defineOperation } from "../src/runtime/operation";

const op = (host?: string) =>
  defineOperation({
    name: "GET /svc/items",
    effect: "read",
    rest: { method: "GET", host, path: "/svc/items", query: (v) => ({ q: v.q }) },
    variables: z.object({ q: z.string() }),
    response: z.object({}),
  });
const base = { origin: "https://www.example.dk", headers: { cookie: "t=1" } };

describe("rest.host", () => {
  test("left out: the origin", () => {
    expect(buildRequest(op(), { q: "a" }, base).url).toBe("https://www.example.dk/svc/items?q=a");
  });
  test("a host on the site's domain gets the request and the session's headers", () => {
    const req = buildRequest(op("api.example.dk"), { q: "a" }, base);
    expect(req.url).toBe("https://api.example.dk/svc/items?q=a");
    expect(req.headers.cookie).toBe("t=1");
  });
  test("a host off the site's domain is a Contract error", () => {
    for (const host of ["api.example.com", "example.dk.evil.test", "evil.test/x"]) {
      expect(() => buildRequest(op(host), { q: "a" }, base)).toThrow(ContractError);
    }
  });
});
