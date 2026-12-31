import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  buildInstallScript,
  buildUninstallScript,
  DEFAULT_RELEASE_VERSION,
} from "../../src/domains/admin-clients/utils/installScript";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

function whichSync(command: string): string {
  const result = spawnSync("sh", ["-c", `command -v '${command}'`], { encoding: "utf8" });
  const resolved = result.stdout.trim();
  if (!resolved) {
    throw new Error(`test dependency not found: ${command}`);
  }
  return resolved;
}

function makeMockEnv(uid: string, withSudo: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "install-script-test-"));
  tempDirs.push(dir);
  const resultFile = join(dir, "result.txt");
  const sudoLog = join(dir, "sudo.log");

  const writeExecutable = (name: string, content: string) => {
    const file = join(dir, name);
    writeFileSync(file, content, { mode: 0o755 });
    chmodSync(file, 0o755);
  };

  writeExecutable(
    "id",
    `#!/bin/sh\nif [ "$1" = "-u" ]; then printf '%s\\n' '${uid}'; else ${whichSync("id")} "$@"; fi\n`,
  );
  writeExecutable(
    "curl",
    `#!/bin/sh
out=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    *) shift ;;
  esac
done
cat > "$out" <<'INSTALLER_EOF'
#!/bin/sh
IFS= read -r tok || tok=""
printf 'ran token=%s\\n' "$tok" > "$RESULT_FILE"
INSTALLER_EOF
`,
  );
  if (withSudo) {
    writeExecutable(
      "sudo",
      `#!/bin/sh\nprintf 'sudo %s\\n' "$*" >> "$SUDO_LOG"\nexec "$@"\n`,
    );
  }
  for (const tool of ["bash", "cat", "mktemp", "rm", "chmod"]) {
    symlinkSync(whichSync(tool), join(dir, tool));
  }
  return { dir, resultFile, sudoLog };
}

function runGeneratedScript(
  script: string,
  mocks: { dir: string; resultFile: string; sudoLog: string },
  input: string,
) {
  return spawnSync("/bin/bash", ["-c", script], {
    input,
    encoding: "utf8",
    env: {
      PATH: mocks.dir,
      RESULT_FILE: mocks.resultFile,
      SUDO_LOG: mocks.sudoLog,
    },
  });
}

describe("generated install/uninstall commands behavior", () => {
  it("generates syntactically valid bash commands", () => {
    expect(DEFAULT_RELEASE_VERSION).toMatch(/^v\d+\.\d+\.\d+$/);
    const scripts = [
      buildInstallScript("valid_token-123", "v0.1.84", "https://status.example.com"),
      buildUninstallScript("v0.1.84"),
    ];
    for (const script of scripts) {
      const result = spawnSync("/bin/bash", ["-n"], { input: script, encoding: "utf8" });
      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
    }
  });

  it("runs without sudo as root, uses sudo when non-root has it, and fails clearly otherwise", () => {
    const install = buildInstallScript("valid_token-123", "v0.1.84", "https://status.example.com");

    // root 且没有 sudo：直接执行成功，并显示 Token 提示
    const rootEnv = makeMockEnv("0", false);
    const rootRun = runGeneratedScript(install, rootEnv, "tok_abc123\n");
    expect(rootRun.status).toBe(0);
    expect(rootRun.stderr).toContain("请粘贴一次性 Agent Token");
    expect(readFileSync(rootEnv.resultFile, "utf8")).toBe("ran token=tok_abc123\n");
    expect(existsSync(rootEnv.sudoLog)).toBe(false);

    // 非 root 但有 sudo：经 sudo 执行
    const sudoEnv = makeMockEnv("501", true);
    const sudoRun = runGeneratedScript(install, sudoEnv, "tok_abc123\n");
    expect(sudoRun.status).toBe(0);
    expect(readFileSync(sudoEnv.resultFile, "utf8")).toBe("ran token=tok_abc123\n");
    expect(readFileSync(sudoEnv.sudoLog, "utf8")).toContain("sudo bash ");
    expect(readFileSync(sudoEnv.sudoLog, "utf8")).toContain("--endpoint https://status.example.com --token-stdin");

    // 非 root 且没有 sudo：清晰报错，不执行安装脚本
    const noSudoEnv = makeMockEnv("501", false);
    const noSudoRun = runGeneratedScript(install, noSudoEnv, "tok_abc123\n");
    expect(noSudoRun.status).not.toBe(0);
    expect(noSudoRun.stderr).toContain("当前用户不是 root 且未找到 sudo");
    expect(existsSync(noSudoEnv.resultFile)).toBe(false);

    // 空 Token：报错退出，不执行安装脚本
    const emptyEnv = makeMockEnv("0", false);
    const emptyRun = runGeneratedScript(install, emptyEnv, "\n");
    expect(emptyRun.status).not.toBe(0);
    expect(emptyRun.stderr).toContain("未输入 Token");
    expect(existsSync(emptyEnv.resultFile)).toBe(false);

    // 卸载命令：root 无 sudo 同样可执行
    const uninstall = buildUninstallScript("v0.1.84");
    const uninstallEnv = makeMockEnv("0", false);
    const uninstallRun = runGeneratedScript(uninstall, uninstallEnv, "");
    expect(uninstallRun.status).toBe(0);
    expect(readFileSync(uninstallEnv.resultFile, "utf8")).toBe("ran token=\n");
  });
});
