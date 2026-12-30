// Not a site: this skill searches the plugin's site skills and has no Captures or Contracts. The file exists for the
// plugin's tooling, which reads every skills/*/cli/src/site.ts: `bun run bump` rewrites `version` (scripts/versions.ts),
// install.sh looks for `needsChrome` (none here), and the daily drift check leaves a skill out with `dailyCheck: false`.
export default {
  plugin: "second-hand-denmark",
  skill: "second-hand-denmark",
  version: "0.2.2",
  dailyCheck: false,
} as const;
