import { spawn } from "node:child_process";
import { realpathSync, statSync } from "node:fs";
import { dirname, extname, isAbsolute, relative, sep } from "node:path";
import { GodoMasterError } from "../errors.js";
import { readTextFile } from "../lib/safe-fs.js";

export type GodotLaunchMode = "editor" | "game";

export interface GodotLaunchInput {
  mode: GodotLaunchMode;
  dryRun?: boolean | undefined;
}

export interface GodotLaunchOutput {
  mode: GodotLaunchMode;
  launchEnabled: boolean;
  launched: boolean;
  dryRun: boolean;
  pid: number | null;
  executablePath: string;
  projectRoot: string;
  argv: string[];
  shell: false;
  detached: true;
  stdio: "ignore";
  startupConfirmed: boolean;
  runtimeVerified: false;
  projectCodeMayExecute: true;
  projectFilesMayBeWrittenByGodot: true;
  warnings: string[];
}

export interface GodotLaunchRunOptions {
  argv: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  shell: false;
  detached: true;
  stdio: "ignore";
}

export interface GodotLaunchProcessResult {
  pid: number;
  startupConfirmed: true;
}

export type GodotLaunchRunner = (
  executablePath: string,
  options: GodotLaunchRunOptions,
) => Promise<GodotLaunchProcessResult>;

const WINDOWS_ENV_KEYS = [
  "SystemRoot", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
  "HOMEDRIVE", "HOMEPATH", "USERNAME", "ProgramData", "ProgramFiles", "ProgramFiles(x86)", "CommonProgramFiles",
] as const;

const POSIX_ENV_KEYS = [
  "HOME", "USER", "LOGNAME", "TMPDIR", "LANG", "LC_ALL", "LC_CTYPE", "DISPLAY", "WAYLAND_DISPLAY",
  "XAUTHORITY", "DBUS_SESSION_BUS_ADDRESS", "XDG_RUNTIME_DIR", "XDG_DATA_HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME",
] as const;

export function buildGodotLaunchEnvironment(
  source: NodeJS.ProcessEnv,
  platform: NodeJS.Platform = process.platform,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const key of platform === "win32" ? WINDOWS_ENV_KEYS : POSIX_ENV_KEYS) {
    if (source[key] !== undefined) env[key] = source[key];
  }
  return env;
}

export function inspectGodotExecutable(executablePath: string, projectRoot: string): string {
  if (!isAbsolute(executablePath)) {
    throw new GodoMasterError("GODOMASTER_GODOT_PATH must be an absolute path.", { code: "INVALID_INPUT" });
  }
  let realPath: string;
  try {
    realPath = realpathSync(executablePath);
  } catch (error) {
    throw new GodoMasterError("The configured Godot executable does not exist.", { code: "NOT_FOUND", cause: error });
  }
  const rel = relative(projectRoot, realPath);
  const inside = rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel));
  if (inside) {
    throw new GodoMasterError("Refusing to launch a Godot executable located inside the project root.", { code: "PATH_FORBIDDEN" });
  }
  const stats = statSync(realPath);
  if (!stats.isFile()) {
    throw new GodoMasterError("The configured Godot path is not a regular file.", { code: "INVALID_INPUT" });
  }
  if (process.platform === "win32" && [".bat", ".cmd", ".ps1"].includes(extname(realPath).toLowerCase())) {
    throw new GodoMasterError("Windows script wrappers are not accepted as the Godot executable.", { code: "INVALID_INPUT" });
  }
  if (process.platform !== "win32" && (stats.mode & 0o111) === 0) {
    throw new GodoMasterError("The configured Godot executable is not executable.", { code: "PATH_FORBIDDEN" });
  }
  return realPath;
}

export function buildGodotLaunchArgv(mode: GodotLaunchMode, projectRoot: string): string[] {
  return mode === "editor" ? ["--path", projectRoot, "--editor"] : ["--path", projectRoot];
}

async function defaultRunner(executablePath: string, options: GodotLaunchRunOptions): Promise<GodotLaunchProcessResult> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const child = spawn(executablePath, options.argv, {
      cwd: options.cwd,
      env: options.env,
      shell: false,
      detached: true,
      windowsHide: true,
      stdio: "ignore",
    });
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill("SIGKILL");
      } catch {
        // The process may already be gone.
      }
      reject(new GodoMasterError("Godot process startup was not confirmed within 5 seconds.", {
        code: "PROCESS_START_FAILED",
        retryable: true,
      }));
    }, 5_000);
    child.once("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new GodoMasterError(`Godot process failed to start: ${error.message}`, {
        code: "PROCESS_START_FAILED",
        cause: error,
      }));
    });
    child.once("spawn", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.on("error", () => undefined);
      child.unref();
      resolve({ pid: child.pid ?? -1, startupConfirmed: true });
    });
  });
}

export async function launchGodot(
  input: GodotLaunchInput,
  context: {
    projectRoot: string;
    godotPath: string | null;
    launchEnabled: boolean;
    runner?: GodotLaunchRunner;
  },
): Promise<GodotLaunchOutput> {
  const dryRun = input.dryRun === true;
  if (!dryRun && !context.launchEnabled) {
    throw new GodoMasterError("Godot process launch is disabled. Set GODOMASTER_ENABLE_PROCESS_LAUNCH=1.", {
      code: "PROCESS_LAUNCH_DISABLED",
    });
  }
  if (!context.godotPath) {
    throw new GodoMasterError("GODOMASTER_GODOT_PATH is required for project launch.", { code: "NOT_FOUND" });
  }
  await readTextFile(context.projectRoot, "project.godot", 1024 * 1024);
  const executablePath = inspectGodotExecutable(context.godotPath, context.projectRoot);
  const argv = buildGodotLaunchArgv(input.mode, context.projectRoot);

  const base: GodotLaunchOutput = {
    mode: input.mode,
    launchEnabled: context.launchEnabled,
    launched: false,
    dryRun,
    pid: null,
    executablePath,
    projectRoot: context.projectRoot,
    argv,
    shell: false,
    detached: true,
    stdio: "ignore",
    startupConfirmed: false,
    runtimeVerified: false,
    projectCodeMayExecute: true,
    projectFilesMayBeWrittenByGodot: true,
    warnings: [
      "Godot may execute @tool scripts, editor plugins, import plugins, or game code and may write .godot/user data.",
      "Process startup confirmation is not proof that the editor loaded the project or that the game runs correctly.",
    ],
  };
  if (dryRun) {
    base.warnings.push("Dry run only; no process was started.");
    return base;
  }

  const runner = context.runner ?? defaultRunner;
  let result: GodotLaunchProcessResult;
  try {
    result = await runner(executablePath, {
      argv,
      cwd: context.projectRoot,
      env: buildGodotLaunchEnvironment(process.env),
      shell: false,
      detached: true,
      stdio: "ignore",
    });
  } catch (error) {
    if (error instanceof GodoMasterError) throw error;
    throw new GodoMasterError(`Godot process failed to start: ${error instanceof Error ? error.message : String(error)}`, {
      code: "PROCESS_START_FAILED",
      cause: error,
    });
  }
  return {
    ...base,
    launched: true,
    pid: result.pid,
    startupConfirmed: result.startupConfirmed,
  };
}
