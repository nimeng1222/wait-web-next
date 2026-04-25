export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let size = Number.isFinite(bytes) ? bytes : 0;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  if (unitIndex === 0) {
    return `${Math.round(size)} ${units[unitIndex]}`;
  }

  if (unitIndex >= 2 && bytes >= 1024 ** 3) {
    return `${size.toFixed(2)} ${units[unitIndex]}`;
  }

  if (size > 99.99) {
    return `${size.toFixed(1)} ${units[unitIndex]}`;
  }

  return `${size.toFixed(2)} ${units[unitIndex]}`;
}

export function formatSpeed(bytes: number): string {
  if (!bytes) {
    return "0 B/s";
  }

  return `${formatBytes(bytes)}/s`;
}

export function formatUptime(seconds: number): string {
  if (!seconds || seconds < 0) {
    return "0s";
  }

  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts: string[] = [];

  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (!parts.length) parts.push(`${Math.floor(seconds % 60)}s`);

  return parts.join(" ");
}
