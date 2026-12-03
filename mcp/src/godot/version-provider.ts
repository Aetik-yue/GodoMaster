import { spawn } from "node:child_process";
import { realpathSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, parse, dirname, relative, sep } from "node:path";
import type { ChildProcessByStdio } from "node:child_process";
import type { Readable } from "node:stream";

export const GODOT_PROBE_ARGV = ["--version"] as const;
export const GODOT_PROBE_TIMEOUT_MS = 5_000;
export const GODOT_PROBE_MAX_OUTPUT_BYTES = 64 * 1024;

export type GodotProbeStatus =
  | "not_configured"
  | "not_found"
  | "invalid_output"
  | "nonzero_exit"
  | "timeout"
  | "error"
  | "detected"
  | "manual";

export interface ParsedGodotVersion {
  exactVersion: string;
  prerelease: boolean;
}

export interface GodotVersionContext {
  projectRoot: string | null;
  /** Value of GODOMASTER_GODOT_PATH only; never a PATH lookup result. */
  godotPath: string | null;
}

export interface GodotVersionProbe {
  status: GodotProbeStatus;
  source: "configured_executable" | "user_supplied" | "none";
  executablePath: string | null;
  exactVersion: string | null;
  raw: string | null;
  prerelease: boolean | null;
  godotInvoked: boolean;
  probeArgv: readonly string[];
  message: string;
}

export interface GodotProbeRunOptions {
  argv: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  maxOutputBytes: number;
  shell: false;
}

export interface GodotProbeProcessResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  outputTruncated: boolean;
  error: unknown;
}

export type GodotVersionRunner = (
  executablePath: string,
  options: GodotProbeRunOptions,
) => Promise<GodotProbeProcessResult>;

export type GodotVersionProvider = (context: GodotVersionContext) => Promise<GodotVersionProbe>;

interface FileIdentity {
  realPath: string;
  size: number;
  mtimeMs: number;
}

interface CachedProbe {
  identity: FileIdentity;
  result: GodotVersionProbe;
}

/** Parse the single line emitted by `godot --version`, rejecting extra output. */
export function parseGodotVersionOutput(output: string): ParsedGodotVersion | null {
  const lines = output.replace(/^\uFEFF/, "").split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  if (lines.length !== 1) return null;
  const raw = lines[0]?.trim() ?? "";
  const match = /^(?:Godot\s+)?v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[.-](.+))?$/i.exec(raw);
  if (!match?.[1] || !match[2]) return null;
  const suffix = (match[4] ?? "").toLowerCase();
  const stableSuffixes = new Set([
    "",
    "stable",
    "mono",
    "official",
    "stable.mono",
    "stable.official",
    "stable.official.hash",
    "stable.steam",
    "stable.steam.hash",
  ]);
  const prerelease = /^(?:dev|alpha|beta|rc)\d*$/.test(suffix);
  const officialHash = /^(?:stable\.)?(?:official|steam)\.[0-9a-f]{8,64}$/.test(suffix);
  if ((!prerelease && !match[3]) || (!stableSuffixes.has(suffix) && !prerelease && !officialHash)) return null;
  return {
    exactVersion: `${match[1]}.${match[2]}${match[3] ? `.${match[3]}` : ""}`,
    prerelease,
  };
}

export function isGodotVersionPrerelease(version: string): boolean {
  return /[.-](?:dev|alpha|beta|rc)\d*$/i.test(version.trim());
}

function neutralWorkingDirectory(): string {
  // A drive/filesystem root cannot be inside a normal project directory.
  return parse(tmpdir()).root;
}

function minimalEnvironment(): NodeJS.ProcessEnv {
  if (process.platform === "win32") {
    const env: NodeJS.ProcessEnv = {};
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    if (process.env.SYSTEMROOT) env.SYSTEMROOT = process.env.SYSTEMROOT;
    if (process.env.WINDIR) env.WINDIR = process.env.WINDIR;
    return env;
  }
  return { LANG: "C", LC_ALL: "C" };
}

function isInsideRoot(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  if (process.platform === "win32") {
    const folded = rel.toLowerCase();
    if (folded === "" || (!folded.startsWith(`..${sep}`) && folded !== ".." && !isAbsolute(folded))) return true;
  } else if (rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel))) {
    return true;
  }

  // Windows can return mixed 8.3 and long paths for the same file. Compare
  // directory identities while walking from the candidate to the filesystem root.
  try {
    const rootStats = statSync(root);
    let current = candidate;
    while (true) {
      const currentStats = statSync(current);
      if (rootStats.ino !== 0 && currentStats.ino === rootStats.ino && currentStats.dev === rootStats.dev) {
        return true;
      }
      const parent = dirname(current);
      if (parent === current) return false;
      current = parent;
    }
  } catch {
    return false;
  }
}

function emptyProbe(status: GodotProbeStatus, message: string): GodotVersionProbe {
  return {
    status,
    source: status === "not_configured" || status === "not_found" ? "none" : "configured_executable",
    executablePath: null,
    exactVersion: null,
    raw: null,
    prerelease: null,
    godotInvoked: false,
    probeArgv: [...GODOT_PROBE_ARGV],
    message,
  };
}

function isMissingFileError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR")
  );
}

function inspectExecutable(
  configuredPath: string,
  projectRoot: string | null,
): { identity?: FileIdentity; probe?: GodotVersionProbe } {
  if (!isAbsolute(configuredPath)) {
    return { probe: emptyProbe("error", "GODOMASTER_GODOT_PATH must be an absolute path.") };
  }

  let realPath: string;
  try {
    realPath = realpathSync(configuredPath);
  } catch (error) {
    return {
      probe: emptyProbe(
        isMissingFileError(error) ? "not_found" : "error",
        isMissingFileError(error)
          ? "The configured Godot executable does not exist."
          : "The configured Godot executable could not be resolved.",
      ),
    };
  }

  if (projectRoot) {
    let canonicalRoot: string;
    try {
      canonicalRoot = realpathSync(projectRoot);
    } catch {
      return { probe: emptyProbe("error", "The project root could not be resolved.") };
    }
    if (isInsideRoot(canonicalRoot, realPath)) {
      return {
        probe: emptyProbe("error", "Refusing to execute a Godot binary located inside the project root."),
      };
    }
  }

  let stats;
  try {
    stats = statSync(realPath);
  } catch (error) {
    return {
      probe: emptyProbe(
        isMissingFileError(error) ? "not_found" : "error",
        isMissingFileError(error)
          ? "The configured Godot executable does not exist."
          : "The configured Godot executable could not be inspected.",
      ),
    };
  }
  if (!stats.isFile()) {
    return { probe: emptyProbe("error", "The configured Godot path is not a regular file.") };
  }
  return { identity: { realPath, size: stats.size, mtimeMs: stats.mtimeMs } };
}

function outputBytes(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

async function runProbe(
  runner: GodotVersionRunner,
  identity: FileIdentity,
): Promise<GodotVersionProbe> {
  let processResult: GodotProbeProcessResult;
  try {
    processResult = await runner(identity.realPath, {
      argv: [...GODOT_PROBE_ARGV],
      cwd: neutralWorkingDirectory(),
      env: minimalEnvironment(),
      timeoutMs: GODOT_PROBE_TIMEOUT_MS,
      maxOutputBytes: GODOT_PROBE_MAX_OUTPUT_BYTES,
      shell: false,
    });
  } catch (error) {
    return {
      ...emptyProbe("error", "The Godot version probe failed to start."),
      executablePath: identity.realPath,
      godotInvoked: false,
      message: error instanceof Error ? error.message : "The Godot version probe failed to start.",
    };
  }

  const base = {
    ...emptyProbe("detected", ""),
    executablePath: identity.realPath,
    godotInvoked: true,
  };
  if (processResult.error) {
    return { ...base, status: "error", godotInvoked: false, message: "The Godot version probe failed to start." };
  }
  if (processResult.timedOut) {
    return { ...base, status: "timeout", message: "The Godot version probe exceeded 5 seconds." };
  }
  if (processResult.outputTruncated || outputBytes(processResult.stdout) + outputBytes(processResult.stderr) > GODOT_PROBE_MAX_OUTPUT_BYTES) {
    return { ...base, status: "invalid_output", message: "The Godot version probe exceeded the 64 KiB output limit." };
  }
  if (processResult.exitCode !== 0) {
    return {
      ...base,
      status: "nonzero_exit",
      message: `The Godot version probe exited with code ${processResult.exitCode ?? "unknown"}.`,
    };
  }

  const raw = `${processResult.stdout}${processResult.stderr}`.trim();
  const parsed = parseGodotVersionOutput(raw);
  if (!parsed) {
    return { ...base, status: "invalid_output", message: "The Godot version probe returned malformed output." };
  }
  return {
    ...base,
    exactVersion: parsed.exactVersion,
    raw,
    prerelease: parsed.prerelease,
    message: parsed.prerelease
      ? "Detected a Godot prerelease; it does not satisfy stable-engine minimum requirements."
      : "Detected the configured Godot engine version.",
  };
}

async function defaultRunner(executablePath: string, options: GodotProbeRunOptions): Promise<GodotProbeProcessResult> {
  return new Promise((resolve) => {
    let child: ChildProcessByStdio<null, Readable, Readable>;
    try {
      child = spawn(executablePath, options.argv, {
        cwd: options.cwd,
        env: options.env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      resolve({ stdout: "", stderr: "", exitCode: null, timedOut: false, outputTruncated: false, error });
      return;
    }

    let stdout = "";
    let stderr = "";
    let bytes = 0;
    let settled = false;
    let timedOut = false;
    let outputTruncated = false;
    let startupError: unknown = null;

    const killChild = () => {
      try {
        child.kill("SIGKILL");
      } catch {
        // The process may already have exited; the probe result is still final.
      }
    };
    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode, timedOut, outputTruncated, error: startupError });
    };
    const stopForLimit = () => {
      outputTruncated = true;
      killChild();
      finish(null);
    };
    const capture = (chunk: Buffer, isError: boolean) => {
      if (settled) return;
      bytes += chunk.length;
      if (bytes > options.maxOutputBytes) {
        stopForLimit();
        return;
      }
      if (isError) stderr += chunk.toString("utf8");
      else stdout += chunk.toString("utf8");
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killChild();
      finish(null);
    }, options.timeoutMs);

    child.once("error", (error) => {
      startupError = error;
      finish(null);
    });
    child.stdout.on("data", (chunk: Buffer) => capture(chunk, false));
    child.stderr.on("data", (chunk: Buffer) => capture(chunk, true));
    child.once("close", (code) => finish(code));
  });
}

/** Create an isolated provider cache. Tests inject a fake runner; production uses spawn. */
export function createGodotVersionProvider(runner: GodotVersionRunner = defaultRunner): GodotVersionProvider {
  const cache = new Map<string, CachedProbe>();
  const inFlight = new Map<string, Promise<GodotVersionProbe>>();

  return async (context) => {
    if (!context.godotPath) return emptyProbe("not_configured", "GODOMASTER_GODOT_PATH is not configured.");
    const inspected = inspectExecutable(context.godotPath, context.projectRoot);
    if (inspected.probe) return inspected.probe;
    const identity = inspected.identity;
    if (!identity) return emptyProbe("error", "The configured Godot executable could not be inspected.");

    const cached = cache.get(identity.realPath);
    if (
      cached &&
      cached.identity.size === identity.size &&
      cached.identity.mtimeMs === identity.mtimeMs
    ) {
      return { ...cached.result, godotInvoked: false, message: "Using the cached Godot version probe." };
    }

    const flightKey = `${identity.realPath}\0${identity.size}\0${identity.mtimeMs}`;
    const existing = inFlight.get(flightKey);
    if (existing) return { ...(await existing), godotInvoked: false };

    const pending = runProbe(runner, identity);
    inFlight.set(flightKey, pending);
    try {
      const result = await pending;
      if (result.status === "detected") cache.set(identity.realPath, { identity, result });
      return result;
    } finally {
      inFlight.delete(flightKey);
    }
  };
}

export const defaultGodotVersionProvider = createGodotVersionProvider();
