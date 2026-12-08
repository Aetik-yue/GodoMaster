import { extname } from "node:path";
import { GodoMasterError } from "../errors.js";
import { readTextFile } from "../lib/safe-fs.js";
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

export type ValidateProjectMode = "import" | "script";

export interface ValidateProjectInput {
  mode: ValidateProjectMode;
  scriptPath?: string | undefined;
  timeoutMs?: number | undefined;
}

export interface ValidateProjectOutput {
  mode: ValidateProjectMode;
  projectRoot: string;
  executablePath: string;
  argv: string[];
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  durationMs: number;
  success: boolean;
  status: "passed" | "failed" | "timeout" | "error";
  validationLevel: "import" | "parse";
  scriptPath: string | null;
  stdout: string;
  stderr: string;
  outputTruncated: boolean;
  godotInvoked: true;
  projectCodeMayExecute: true;
  projectFilesMayBeWrittenByGodot: true;
  warnings: string[];
}

function normalizeScriptPath(value: string): string {
  const path = value.startsWith("res://") ? value.slice("res://".length) : value;
  if (!path || path.includes("\0") || extname(path).toLowerCase() !== ".gd") {
    throw new GodoMasterError("scriptPath must point to a project-relative .gd file.", { code: "INVALID_INPUT" });
  }
  return path;
}

export async function validateProject(
  projectRoot: string,
  input: ValidateProjectInput,
  context: {
    godotPath: string | null;
    engineExecutionEnabled: boolean;
    runner?: GodotCommandRunner | undefined;
  },
): Promise<ValidateProjectOutput> {
  if (!context.engineExecutionEnabled) {
    throw new GodoMasterError("Engine execution is disabled. Set GODOMASTER_ENABLE_ENGINE_EXECUTION=1.", {
      code: "ENGINE_EXECUTION_DISABLED",
    });
  }
  await readTextFile(projectRoot, "project.godot", 1024 * 1024);
  const warnings: string[] = [];
  let scriptPath: string | null = null;
  let argv: string[];
  if (input.mode === "script") {
    if (!input.scriptPath) {
      throw new GodoMasterError("scriptPath is required when mode is script.", { code: "INVALID_INPUT" });
    }
    const relativeScript = normalizeScriptPath(input.scriptPath);
    await readTextFile(projectRoot, relativeScript, 1024 * 1024);
    scriptPath = `res://${relativeScript.replace(/\\/g, "/")}`;
    argv = ["--headless", "--path", projectRoot, "--check-only", "--script", scriptPath];
    warnings.push("Script validation checks one GDScript file for parse/compile errors only.");
  } else {
    argv = ["--headless", "--path", projectRoot, "--editor", "--quit"];
    warnings.push("Import validation may import resources and execute project @tool scripts or editor plugins.");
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
    throw engineExecutionError(`Godot validation could not run: ${error instanceof Error ? error.message : String(error)}`, error);
  }
  if (result.error) {
    warnings.push(`Godot validation process error: ${result.error instanceof Error ? result.error.message : String(result.error)}`);
  }
  const status = result.timedOut
    ? "timeout"
    : result.error || result.exitCode === null
      ? "error"
      : result.exitCode === 0
        ? "passed"
        : "failed";
  warnings.push("Godot exit 0 for import/parse checks is not proof that scenes, tests, runtime behavior, visuals, or exports are valid.");

  return {
    mode: input.mode,
    projectRoot,
    executablePath: prepared.executablePath,
    argv: prepared.argv,
    exitCode: result.exitCode,
    signal: result.signal,
    timedOut: result.timedOut,
    durationMs: result.durationMs,
    success: status === "passed",
    status,
    validationLevel: input.mode === "import" ? "import" : "parse",
    scriptPath,
    stdout: result.stdout,
    stderr: result.stderr,
    outputTruncated: result.outputTruncated,
    godotInvoked: true,
    projectCodeMayExecute: true,
    projectFilesMayBeWrittenByGodot: true,
    warnings,
  };
}
