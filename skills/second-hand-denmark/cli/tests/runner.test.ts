import { expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { binaryPath, commandFor, failureReason, skillsDir } from "../src/runner";

const skills = () => mkdtempSync(join(tmpdir(), "shd-skills-"));

test("from source, the skills dir is the plugin's skills/ folder", () => {
  expect(skillsDir()).toBe(join(import.meta.dir, "..", "..", ".."));
});

test("from source, the skill's main.ts runs with bun, even where a binary is installed", async () => {
  const dir = skills();
  mkdirSync(join(dir, "dba", "bin"), { recursive: true });
  mkdirSync(join(dir, "dba", "cli", "src"), { recursive: true });
  writeFileSync(join(dir, "dba", "cli", "src", "main.ts"), "");
  writeFileSync(binaryPath("dba", dir), "");
  expect(await commandFor("dba", dir)).toEqual([process.execPath, join(dir, "dba", "cli", "src", "main.ts")]);
});

test("an installed binary runs when the skill has no source", async () => {
  const dir = skills();
  mkdirSync(join(dir, "dba", "bin"), { recursive: true });
  writeFileSync(binaryPath("dba", dir), "");
  expect(await commandFor("dba", dir)).toEqual([binaryPath("dba", dir)]);
});

test("with neither, install.sh fetches the binary once", async () => {
  const dir = skills();
  mkdirSync(join(dir, "vinted"), { recursive: true });
  const bin = binaryPath("vinted", dir);
  const count = join(dir, "count");
  writeFileSync(join(dir, "vinted", "install.sh"), `echo x >> "${count}"\nmkdir -p "$(dirname "${bin}")"\ntouch "${bin}"\n`);
  chmodSync(join(dir, "vinted", "install.sh"), 0o755);
  const [a, b] = await Promise.all([commandFor("vinted", dir), commandFor("vinted", dir)]);
  expect(a).toEqual([bin]);
  expect(b).toEqual([bin]);
  expect(readFileSync(count, "utf8")).toBe("x\n");
});

test("a skill that is not there throws", async () => {
  await expect(commandFor("nope", skills())).rejects.toThrow("skill nope is not in");
});

test("failureReason reads the site's envelope, else its stderr", () => {
  const envelope = JSON.stringify({ error: { kind: "network", blocked: "sign-in-wall", message: "Facebook asks to sign in" } });
  expect(failureReason({ code: 5, stdout: envelope, stderr: "", timedOut: false }, 90_000)).toBe("network (sign-in-wall): Facebook asks to sign in");
  expect(failureReason({ code: 1, stdout: "", stderr: "a\nboom\n", timedOut: false }, 90_000)).toBe("boom");
  expect(failureReason({ code: 1, stdout: "", stderr: "", timedOut: false }, 90_000)).toBe("exit 1");
  expect(failureReason({ code: null, stdout: "", stderr: "", timedOut: true }, 90_000)).toBe("timed out after 90 s");
});
