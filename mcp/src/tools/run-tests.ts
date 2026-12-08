import { lstat } from "node:fs/promises";
import { extname } from "node:path";
import { GodoMasterError } from "../errors.js";
import { readTextFile, resolveSafePath } from "../lib/safe-fs.js";
import {
  DEFAULT_ENGINE_TIMEOUT_MS,
  DEFAULT_ENGINE_OUTPUT_BYTES,
  MAX_ENGINE_TIMEOUT_MS,
  defaultGodotCommandRunner,
  engineExecutionError,
  prepareEngineCommand,
  type GodotCommandResult,
  type GodotCommandRunner,
} from "../godot/process-runner.js";

export type TestRunnerKind = "gdunit4" | "custom";

export interface RunTestsInput {
  runner: TestRunnerKind;
  testRoot?: string | undefined;
  scriptPath?: string | undefined;
  timeoutMs?: number | undefined;
}

export interface RunTestsOutput {
  runner: TestRunnerKind;
  projectRoot: string;
  executablePath: string;
  argv: string[];
  testRoot: string | null;
  scriptPath: string | null;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  durationMs: number;
  success: boolean;
  status: "passed" | "failed" | "timeout" | "error";
  stdout: string;
  stderr: string;
  outputTruncated: boolean;
  godotInvoked: true;
  projectCodeExecuted: true;
  warnings: string[];
}

function normalizeResourcePath(value: string, kind: "directory" | "script"): string {
  const path = value.startsWith("res://") ? value.slice("res://".length) : value;
  if (!path || path.includes("\0")) {
    throw new GodoMasterError(`${kind === "script" ? "scriptPath" : "testRoot"} must be a project-relative path.`, {
      code: "INVALID_INPUT",
    });
  }
  if (kind === "script" && extname(path).toLowerCase() !== ".gd") {
    throw new GodoMasterError("scriptPath must point to a project-relative .gd file.", { code: "INVALID_INPUT" });
  }
  return path;
}

async function requireDirectory(projectRoot: string, path: string): Promise<string> {
  const safePath = await resolveSafePath(projectRoot, path);
  const stats = await lstat(safePath);
  if (!stats.isDirectory()) {
    throw new GodoMasterError(`Test root is not a directory: ${path}`, { code: "INVALID_INPUT" });
  }
  return `res://${path.replace(/\\/g, "/")}`;
}

export async function runTests(
  projectRoot: string,
  input: RunTestsInput,
  context: {
    godotPath: string | null;
    engineExecutionEnabled: boolean;
    runner?: GodotCommandRunner | undefined;
  },
): Promise<RunTestsOutput> {
  if (!context.engineExecutionEnabled) {
    throw new GodoMasterError("Engine execution is disabled. Set GODOMASTER_ENABLE_ENGINE_EXECUTION=1.", {
      code: "ENGINE_EXECUTION_DISABLED",
    });
  }
  await readTextFile(projectRoot, "project.godot", 1024 * 1024);
  const warnings: string[] = [];
  let testRoot: string | null = null;
  let scriptPath: string | null = null;
  let argv: string[];
  if (input.runner === "gdunit4") {
    testRoot = await requireDirectory(projectRoot, normalizeResourcePath(input.testRoot ?? "res://tests", "directory"));
    try {
      await readTextFile(projectRoot, "addons/gdUnit4/bin/GdUnitCmdTool.gd", 1024 * 1024);
    } catch (error) {
      if (error instanceof GodoMasterError && error.code === "NOT_FOUND") {
        throw new GodoMasterError(
          "GdUnit4 command-line entry was not found at res://addons/gdUnit4/bin/GdUnitCmdTool.gd.",
          { code: "TEST_RUNNER_NOT_FOUND", cause: error },
        );
      }
      throw error;
    }
    argv = [
      "--headless",
      "--path",
      projectRoot,
      "--script",
      "res://addons/gdUnit4/bin/GdUnitCmdTool.gd",
      "-a",
      testRoot,
    ];
    warnings.push("GdUnit4 output depends on the installed addon version; raw output and exit code are reported without reinterpretation.");
  } else {
    if (!input.scriptPath) {
      throw new GodoMasterError("scriptPath is required when runner is custom.", { code: "INVALID_INPUT" });
    }
    const relativeScript = normalizeResourcePath(input.scriptPath, "script");
    await readTextFile(projectRoot, relativeScript, 1024 * 1024);
    scriptPath = `res://${relativeScript.replace(/\\/g, "/")}`;
    argv = ["--headless", "--path", projectRoot, "--script", scriptPath];
    warnings.push("Custom test entry scripts execute project code; the runner only captures the fixed Godot invocation and its output.");
  }
  const prepared = await prepareEngineCommand(projectRoot, context.godotPath, argv);
  const timeoutMs = Math.min(MAX_ENGINE_TIMEOUT_MS, Math.max(5_000, Math.floor(input.timeoutMs ?? DEFAULT_ENGINE_TIMEOUT_MS)));
  const runner = context.runner ?? defaultGodotCommandRunner;
  let result: GodotCommandResult;
  try {
    result = await runner(prepared.executablePath, {
      argv: prepared.argv,
      cwd: prepared.cwd,
      env: prepared.env,
      timeoutMs,
      maxOutputBytes: DEFAULT_ENGINE_OUTPUT_BYTES,
      shell: false,
    });
  } catch (error) {
    throw engineExecutionError(`Godot tests could not run: ${error instanceof Error ? error.message : String(error)}`, error);
  }
  if (result.error) {
    warnings.push(`Godot test process error: ${result.error instanceof Error ? result.error.message : String(result.error)}`);
  }
  const status = result.timedOut
    ? "timeout"
    : result.error || result.exitCode === null
      ? "error"
      : result.exitCode === 0
        ? "passed"
        : "failed";
  warnings.push("Test exit 0 only reflects the selected runner's process exit; inspect the captured output for skipped, flaky, or missing tests.");

  return {
    runner: input.runner,
    projectRoot,
    executablePath: prepared.executablePath,
    argv: prepared.argv,
    testRoot,
    scriptPath,
    exitCode: result.exitCode,
    signal: result.signal,
    timedOut: result.timedOut,
    durationMs: result.durationMs,
    success: status === "passed",
    status,
    stdout: result.stdout,
    stderr: result.stderr,
    outputTruncated: result.outputTruncated,
    godotInvoked: true,
    projectCodeExecuted: true,
    warnings,
  };
}
