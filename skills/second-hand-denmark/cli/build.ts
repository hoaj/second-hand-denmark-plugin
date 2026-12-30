// Compiles src/main.ts into one self-contained binary.
// Usage: bun build.ts <bun-target> <outfile>
//   bun-target: bun-darwin-arm64 | bun-darwin-x64 | bun-linux-x64 | bun-linux-arm64 | bun-windows-x64
import { rm } from "node:fs/promises";
import { join } from "node:path";

export const TARGETS = [
  "bun-darwin-arm64",
  "bun-darwin-x64",
  "bun-linux-x64",
  "bun-linux-arm64",
  "bun-windows-x64",
] as const;

async function main(argv: string[]): Promise<number> {
  const [target, outfile] = argv;
  if (!target || !outfile || !target.startsWith("bun-")) {
    console.error(`usage: bun build.ts <bun-target> <outfile>\n  targets: ${TARGETS.join(" ")}`);
    return 2;
  }
  const result = await Bun.build({
    entrypoints: [join(import.meta.dir, "src", "main.ts")],
    compile: { target: target as Bun.Build.CompileTarget, outfile },
    // No minify: stack traces keep function names. The embedded source map maps frames back to src/ paths.
    sourcemap: "linked",
    bytecode: true,
    format: "esm",
  }).catch((err: unknown) => ({ success: false as const, logs: [err] }));
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    return 1;
  }
  // The map is embedded in the binary; the copy written next to it would only clutter dist/.
  for (const output of result.outputs) {
    if (output.kind === "sourcemap") await rm(output.path, { force: true });
  }
  console.error(`built ${outfile} for ${target}`);
  return 0;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
