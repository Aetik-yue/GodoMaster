import { spawn } from "node:child_process";
import { GodoMasterError } from "../errors.js";
import { buildGodotLaunchEnvironment, inspectGodotExecutable } from "./launch-provider.js";

export const DEFAULT_ENGINE_TIMEOUT_MS = 60_000;
export const MAX_ENGINE_TIMEOUT_MS = 300_000;
export const DEFAULT_ENGINE_OUTPUT_BYTES = 256 * 1024;

export interface GodotCommandRunOptions {
  argv: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  maxOutputBytes: number;
  shell: false;
}

export interface GodotCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  outputTruncated: boolean;
  durationMs: number;
  error: unknown;
}

export type GodotCommandRunner = (
  executablePath: string,
  options: GodotCommandRunOptions,
) => Promise<GodotCommandResult>;

function appendOutput(state: { value: string; bytes: number; truncated: boolean }, chunk: Buffer, maxBytes: number): void {
  if (state.bytes >= maxBytes) {
    state.truncated = true;
    return;
  }
  const remaining = maxBytes - state.bytes;
  const slice = chunk.byteLength > remaining ? chunk.subarray(0, remaining) : chunk;
  state.value += slice.toString("utf8");
  state.bytes += slice.byteLength;
  if (slice.byteLength < chunk.byteLength) state.truncated = true;
}

export function defaultGodotCommandRunner(
  executablePath: string,
  options: GodotCommandRunOptions,
): Promise<GodotCommandResult> {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const stdout = { value: "", bytes: 0, truncated: false };
    const stderr = { value: "", bytes: 0, truncated: false };
    let settled = false;
    let timedOut = false;
    let spawnError: unknown = null;
    let child;
    try {
      child = spawn(executablePath, options.argv, {
        cwd: options.cwd,
        env: options.env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      resolve({
        stdout: "",
        stderr: "",
        exitCode: null,
        signal: null,
        timedOut: false,
        outputTruncated: false,
        durationMs: Date.now() - startedAt,
        error,
      });
      return;
    }

    const finish = (exitCode: number | null, signal: NodeJS.Signals | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout: stdout.value,
        stderr: stderr.value,
        exitCode,
        signal,
        timedOut,
        outputTruncated: stdout.truncated || stderr.truncated,
        durationMs: Date.now() - startedAt,
        error: spawnError,
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, options.timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => appendOutput(stdout, chunk, options.maxOutputBytes));
    child.stderr?.on("data", (chunk: Buffer) => appendOutput(stderr, chunk, options.maxOutputBytes));
    child.once("error", (error) => {
      spawnError = error;
      if (!child.pid) finish(null, null);
    });
    child.once("close", (exitCode, signal) => finish(exitCode, signal));
  });
}

export async function prepareEngineCommand(
  projectRoot: string,
  godotPath: string | null,
  argv: string[],
): Promise<{ executablePath: string; argv: string[]; cwd: string; env: NodeJS.ProcessEnv }> {
  if (!godotPath) {
    throw new GodoMasterError("GODOMASTER_GODOT_PATH is required for Godot execution.", { code: "NOT_FOUND" });
  }
  const executablePath = inspectGodotExecutable(godotPath, projectRoot);
  return {
    executablePath,
    argv,
    cwd: projectRoot,
    env: buildGodotLaunchEnvironment(process.env),
  };
}

export function engineExecutionError(message: string, cause?: unknown): GodoMasterError {
  return new GodoMasterError(message, {
    code: "PROCESS_START_FAILED",
    retryable: true,
    cause,
  });
}
