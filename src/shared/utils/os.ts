const IMAGE_MAP: Array<{ match: RegExp; image: string }> = [
  { match: /ubuntu/i, image: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/ubuntu/ubuntu-plain.svg" },
  { match: /debian/i, image: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/debian/debian-plain.svg" },
  { match: /centos|alma|rocky|red hat|rhel/i, image: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/redhat/redhat-original.svg" },
  { match: /arch/i, image: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/archlinux/archlinux-original.svg" },
  { match: /fedora/i, image: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/fedora/fedora-original.svg" },
  { match: /alpine/i, image: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/alpinejs/alpinejs-original.svg" },
  { match: /windows/i, image: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/windows8/windows8-original.svg" },
  { match: /mac|darwin|osx/i, image: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/apple/apple-original.svg" },
];

const DEFAULT_IMAGE = "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/linux/linux-original.svg";

export function getOSImage(osString: string): string {
  const match = IMAGE_MAP.find((entry) => entry.match.test(osString || ""));
  return match?.image ?? DEFAULT_IMAGE;
}
