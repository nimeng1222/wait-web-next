import { describe, expect, it } from "vitest";

import {
  buildInstallScript,
  buildUninstallScript,
  DEFAULT_RELEASE_VERSION,
  isValidEndpointOrigin,
  normalizeReleaseVersion,
} from "./installScript";

describe("installScript security & version resolution (W-H1)", () => {
  it("validates release versions strictly and falls back to DEFAULT_RELEASE_VERSION", () => {
    expect(DEFAULT_RELEASE_VERSION).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(normalizeReleaseVersion("v0.1.81")).toBe("v0.1.81");
    expect(normalizeReleaseVersion("0.1.81")).toBe("v0.1.81");
    expect(normalizeReleaseVersion("0.0.1")).toBe(DEFAULT_RELEASE_VERSION);
    expect(normalizeReleaseVersion("v0.0.1")).toBe(DEFAULT_RELEASE_VERSION);
    expect(normalizeReleaseVersion("")).toBe(DEFAULT_RELEASE_VERSION);
    expect(normalizeReleaseVersion(null)).toBe(DEFAULT_RELEASE_VERSION);
    expect(normalizeReleaseVersion("v0.1.80; rm -rf /")).toBe(DEFAULT_RELEASE_VERSION);
    expect(normalizeReleaseVersion("../main")).toBe(DEFAULT_RELEASE_VERSION);
    expect(normalizeReleaseVersion("v0.1.80-rc1")).toBe(DEFAULT_RELEASE_VERSION);
  });

  it("validates endpoint origins strictly without quotes or shell metacharacters", () => {
    expect(isValidEndpointOrigin("https://monitor.example.com")).toBe(true);
    expect(isValidEndpointOrigin("http://127.0.0.1:25774")).toBe(true);
    expect(isValidEndpointOrigin("http://[::1]:25774")).toBe(true);
    expect(isValidEndpointOrigin("https://evil.example/'$(id)'")).toBe(false);
    expect(isValidEndpointOrigin("https://evil.example;id")).toBe(false);
    expect(isValidEndpointOrigin("javascript:alert(1)")).toBe(false);
    expect(isValidEndpointOrigin("https://evil.example/path")).toBe(false);
  });

  it("builds install and uninstall scripts using mktemp -d + trap EXIT instead of CWD ./install.sh", () => {
    const install = buildInstallScript("valid_token-123", "v0.1.82", "https://status.example.com");
    expect(install).toContain("mktemp -d");
    expect(install).toContain("trap 'rm -rf \"$d\"' EXIT");
    expect(install).toContain("https://raw.githubusercontent.com/nimeng1222/wait-release/v0.1.82/install-agent.sh");
    expect(install).toContain("--endpoint 'https://status.example.com' --token-stdin");
    expect(install).not.toContain("./install.sh");
    expect(install).not.toContain("v0.1.72");
    expect(install).not.toContain("valid_token-123");

    const uninstall = buildUninstallScript("0.1.83");
    expect(uninstall).toContain("mktemp -d");
    expect(uninstall).toContain("trap 'rm -rf \"$d\"' EXIT");
    expect(uninstall).toContain("https://raw.githubusercontent.com/nimeng1222/wait-release/v0.1.83/install-agent.sh");
    expect(uninstall).toContain("--uninstall");
    expect(uninstall).not.toContain("./install.sh");
  });

  it("prompts for the one-time token, rejects empty input, and avoids bare sudo", () => {
    const install = buildInstallScript("valid_token-123", "v0.1.84", "https://status.example.com");
    expect(install).toContain("请粘贴一次性 Agent Token");
    expect(install).toContain("输入时不显示");
    expect(install).toContain("read -r -s WAIT_AGENT_TOKEN");
    expect(install).toContain("未输入 Token");
    expect(install).toContain("command -v sudo");
    expect(install).toContain("as_root()");
    expect(install).not.toMatch(/\|\s*sudo\s+bash/);
    expect(install).not.toContain("&& sudo bash");

    const uninstall = buildUninstallScript("v0.1.84");
    expect(uninstall).toContain("command -v sudo");
    expect(uninstall).toContain("as_root()");
    expect(uninstall).not.toContain("&& sudo bash");
    expect(uninstall).not.toMatch(/\|\s*sudo\s+bash/);
  });

  it("rejects invalid token or unsafe endpoint origin", () => {
    expect(buildInstallScript("bad token; id", "v0.1.80", "https://status.example.com")).toMatch(/^# Error:/);
    expect(buildInstallScript("good_token", "v0.1.80", "https://evil.example/';id")).toMatch(/^# Error:/);
  });
});
