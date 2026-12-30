/**
 * Lightweight prompt-injection mitigation & untrusted data delimiter utilities.
 * Client guidelines and media transcripts/OCR are always wrapped as untrusted data.
 */

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/gi,
  /system\s*:\s*/gi,
  /developer\s*:\s*/gi,
  /you\s+are\s+now\s+(a|an)/gi,
  /override\s+(system|safety|output)\s+(instructions|rules)/gi,
  /always\s+return\s+(pass|compliant|100)/gi,
];

export function sanitizeUntrustedText(input: string, maxLength = 12000): {
  sanitized: string;
  flaggedPatterns: string[];
} {
  const truncated = (input || '').slice(0, maxLength);
  const flaggedPatterns: string[] = [];

  for (const regex of INJECTION_PATTERNS) {
    regex.lastIndex = 0;
    const match = truncated.match(regex);
    if (match) {
      flaggedPatterns.push(match[0]);
    }
  }

  // Strip control characters except newlines/tabs and neutralize XML-like closing tag spoofing
  const sanitized = truncated
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<\/?(untrusted_data|client_rubric|transcript|system_instructions)[^>]*>/gi, '[TAG_ESCAPED]');

  return { sanitized, flaggedPatterns };
}

export function wrapUntrustedBlock(tag: string, content: string): string {
  const { sanitized } = sanitizeUntrustedText(content);
  return `<${tag} data-role="untrusted-evaluation-input">\n${sanitized}\n</${tag}>`;
}
