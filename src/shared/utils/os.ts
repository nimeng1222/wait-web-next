// OS 图标自托管（review-2026-07-21 F2）：原为 cdn.jsdelivr.net 外链，无完整性校验。
// 已下载到 public/os-icons/ 本地提供，去除第三方 CDN 供应链风险。
const IMAGE_MAP: Array<{ match: RegExp; image: string }> = [
  { match: /ubuntu/i, image: "/os-icons/ubuntu.svg" },
  { match: /debian/i, image: "/os-icons/debian.svg" },
  { match: /centos|alma|rocky|red hat|rhel/i, image: "/os-icons/redhat.svg" },
  { match: /arch/i, image: "/os-icons/archlinux.svg" },
  { match: /fedora/i, image: "/os-icons/fedora.svg" },
  { match: /alpine/i, image: "/os-icons/alpine.svg" },
  { match: /windows/i, image: "/os-icons/windows.svg" },
  { match: /mac|darwin|osx/i, image: "/os-icons/apple.svg" },
];

const DEFAULT_IMAGE = "/os-icons/linux.svg";

export function getOSImage(osString: string): string {
  const match = IMAGE_MAP.find((entry) => entry.match.test(osString || ""));
  return match?.image ?? DEFAULT_IMAGE;
}
