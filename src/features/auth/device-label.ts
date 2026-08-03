const BROWSER_PATTERNS: [RegExp, string][] = [
  [/Edg\/[\d.]+/, "Edge"],
  [/OPR\/[\d.]+|Opera/, "Opera"],
  [/Chrome\/[\d.]+/, "Chrome"],
  [/CriOS\/[\d.]+/, "Chrome"],
  [/Firefox\/[\d.]+/, "Firefox"],
  [/FxiOS\/[\d.]+/, "Firefox"],
  [/Safari\/[\d.]+/, "Safari"],
];

const OS_PATTERNS: [RegExp, string][] = [
  [/Windows NT/, "Windows"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Android/, "Android"],
  [/iPhone|iPad|iPod/, "iOS"],
  [/Linux/, "Linux"],
];

function detectBrowser(ua: string): string | null {
  for (const [pattern, name] of BROWSER_PATTERNS) {
    if (pattern.test(ua)) return name;
  }
  return null;
}

function detectOs(ua: string): string | null {
  for (const [pattern, name] of OS_PATTERNS) {
    if (pattern.test(ua)) return name;
  }
  return null;
}

export function normalizeUserAgent(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 512);
  return trimmed.length > 0 ? trimmed : null;
}

export function formatDeviceLabel(userAgent: string | null | undefined): string {
  if (!userAgent?.trim()) return "Unknown device";

  const browser = detectBrowser(userAgent);
  const os = detectOs(userAgent);

  if (browser && os) return `${browser} on ${os}`;
  if (browser) return browser;
  if (os) return os;
  return "Unknown device";
}
