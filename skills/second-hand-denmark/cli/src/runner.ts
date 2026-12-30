// Runs a site skill's CLI as a subprocess: its installed binary (skills/<skill>/bin/<skill>), fetched once with its
// install.sh when missing; when this wrapper runs from source, the skill's own source (`bun skills/<skill>/cli/src/main.ts`),
// so the wrapper and the sites are the same checkout even where an older binary is installed.
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export type RunResult = { code: number | null; stdout: string; stderr: string; timedOut: boolean };
/** Runs one site skill with argv; `code` is null when the timeout killed it. Throws when the skill cannot be started. */
export type Run = (skill: string, args: string[], timeoutMs: number) => Promise<RunResult>;

export const isCompiled = () => import.meta.path.includes("$bunfs") || import.meta.path.includes("~BUN");

/** The plugin's skills/ folder: the binary sits in skills/second-hand-denmark/bin/, the source in .../cli/src/. */
export function skillsDir(): string {
  return isCompiled() ? resolve(dirname(process.execPath), "..", "..") : resolve(import.meta.dir, "..", "..", "..");
}

export function binaryPath(skill: string, dir = skillsDir()): string {
  return join(dir, skill, "bin", skill + (process.platform === "win32" ? ".exe" : ""));
}

const installs = new Map<string, Promise<void>>();

/** Runs the skill's install.sh once per process, however many calls want the binary at the same time. */
function install(skill: string, dir: string): Promise<void> {
  let p = installs.get(skill);
  if (!p) {
    p = (async () => {
      const proc = Bun.spawn(["bash", join(dir, skill, "install.sh")], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
      const [stderr, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
      if (code !== 0) throw new Error(`install.sh failed: ${lastLine(stderr) || `exit ${code}`}`);
    })();
    installs.set(skill, p);
  }
  return p;
}

/** The argv that starts the skill's CLI. */
export async function commandFor(skill: string, dir = skillsDir()): Promise<string[]> {
  const src = join(dir, skill, "cli", "src", "main.ts");
  // From source, process.execPath is bun itself.
  if (!isCompiled() && existsSync(src)) return [process.execPath, src];
  const bin = binaryPath(skill, dir);
  if (existsSync(bin)) return [bin];
  if (!existsSync(join(dir, skill, "install.sh"))) throw new Error(`skill ${skill} is not in ${dir}`);
  await install(skill, dir);
  if (!existsSync(bin)) throw new Error(`install.sh did not produce ${bin}`);
  return [bin];
}

export function lastLine(text: string): string {
  return text.trim().split("\n").filter(Boolean).pop()?.slice(0, 300) ?? "";
}

export const runSite: Run = async (skill, args, timeoutMs) => {
  const cmd = await commandFor(skill);
  const proc = Bun.spawn([...cmd, ...args], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    proc.kill();
  }, timeoutMs);
  try {
    const [stdout, stderr, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
    return { code: timedOut ? null : code, stdout, stderr, timedOut };
  } finally {
    clearTimeout(timer);
  }
};

/** Why a run failed, from the site CLI's error envelope ({"error": {kind, message}} on stdout), else its stderr. */
export function failureReason(r: RunResult, timeoutMs: number): string {
  if (r.timedOut) return `timed out after ${Math.round(timeoutMs / 1000)} s`;
  try {
    const err = JSON.parse(r.stdout)?.error;
    if (err?.message) return `${err.kind ?? "error"}${err.blocked ? ` (${err.blocked})` : ""}: ${err.message}`;
  } catch {
    // no envelope: a crash before it
  }
  return lastLine(r.stderr) || `exit ${r.code}`;
}
