/**
 * Masks things that look like secrets before text is shown.
 * Display-only: the stored data is never changed.
 */
const PATTERNS: [RegExp, string][] = [
  [/\bsk-ant-[A-Za-z0-9_-]{16,}/g, "sk-ant-•••"],
  [/\bsk-[A-Za-z0-9_-]{20,}/g, "sk-•••"],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, "gh•_•••"],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/g, "github_pat_•••"],
  [/\b(AKIA|ASIA)[A-Z0-9]{16}\b/g, "$1•••"],
  [/\bxox[abpr]-[A-Za-z0-9-]{10,}/g, "xox•-•••"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/g, "AIza•••"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "<jwt •••>"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "<private key •••>"],
  // KEY=value / "token": "value" where the name sounds secret
  [
    /\b([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|APIKEY|PRIVATE_KEY|ACCESS_KEY)[A-Z0-9_]*)(\s*[=:]\s*)(["']?)[^\s"'`…]+\3/gi,
    "$1$2$3•••$3",
  ],
  [/(\/\/[^:/\s]+:)[^@/\s]{3,}(@)/g, "$1•••$2"], // user:password@host in URLs
];

export function redact(text: string): string {
  let out = text;
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep);
  return out;
}
