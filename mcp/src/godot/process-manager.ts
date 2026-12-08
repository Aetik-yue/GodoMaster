import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, open, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GodoMasterError } from "../errors.js";
import {
  launchGodot,
  type GodotLaunchMode,
  type GodotLaunchRunOptions,
} from "./launch-provider.js";

export type ManagedProcessStatus = "running" | "stopping" | "exited" | "stopped" | "unknown";

export interface ManagedProcessSummary {
  jobId: string;
  pid: number;
  mode: GodotLaunchMode;
  projectRoot: string;
  executablePath: string;
  startedAt: string;
  status: ManagedProcessStatus;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  logPath: string;
  logBytes: number;
}

export interface ManagedLaunchOutput {
  jobId: string | null;
  logPath: string | null;
  logCaptured: boolean;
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
  stdio: "log-file";
  startupConfirmed: boolean;
  runtimeVerified: false;
  projectCodeMayExecute: true;
  projectFilesMayBeWrittenByGodot: true;
  warnings: string[];
}

export interface ManagedChild {
  pid?: number | undefined;
  exitCode?: number | null | undefined;
  kill(signal?: NodeJS.Signals): boolean;
  once(event: "exit", listener: (code: number | null, signal: NodeJS.Signals | null) => void): this;
  once(event: "error", listener: (error: Error) => void): this;
}

export interface ManagedProcessStarter {
  (
    executablePath: string,
    options: {
      argv: string[];
      cwd: string;
      env: NodeJS.ProcessEnv;
      logPath: string;
    },
  ): Promise<{ pid: number; child: ManagedChild }>;
}

export interface ProcessLogOutput {
  jobId: string;
  logPath: string;
  offset: number;
  content: string;
  totalChars: number;
  truncated: boolean;
  nextOffset?: number;
}

interface JobRecord extends ManagedProcessSummary {
  child: ManagedChild;
  stopRequested: boolean;
  exitPromise: Promise<void>;
  resolveExit: () => void;
}

function isMissingFileError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error.code === "ENOENT" || error.code === "ENOTDIR");
}

const defaultStarter: ManagedProcessStarter = async (executablePath, options) => {
  const handle = await open(options.logPath, "a");
  try {
    const child = spawn(executablePath, options.argv, {
      cwd: options.cwd,
      env: options.env,
      shell: false,
      detached: true,
      windowsHide: true,
      stdio: ["ignore", handle.fd, handle.fd],
    });
    await new Promise<void>((resolve, reject) => {
      const onSpawn = (): void => {
        child.off("error", onError);
        resolve();
      };
      const onError = (error: Error): void => {
        child.off("spawn", onSpawn);
        reject(error);
      };
      child.once("spawn", onSpawn);
      child.once("error", onError);
    });
    if (child.pid === undefined) {
      child.kill("SIGKILL");
      throw new Error("Godot process started without a PID.");
    }
    child.unref();
    return { pid: child.pid, child: child as unknown as ManagedChild };
  } finally {
    await handle.close();
  }
};

export class GodotProcessManager {
  private readonly jobs = new Map<string, JobRecord>();
  private readonly starter: ManagedProcessStarter;
  private logDirectoryPromise: Promise<string> | null = null;
  private readonly logDirectory: string | undefined;

  constructor(options: { logDirectory?: string | undefined; starter?: ManagedProcessStarter | undefined } = {}) {
    this.logDirectory = options.logDirectory;
    this.starter = options.starter ?? defaultStarter;
  }

  private async ensureLogDirectory(): Promise<string> {
    if (this.logDirectory) {
      await mkdir(this.logDirectory, { recursive: true });
      return this.logDirectory;
    }
    this.logDirectoryPromise ??= mkdtemp(join(tmpdir(), "godomaster-process-logs-"));
    return this.logDirectoryPromise;
  }

  async launch(
    input: { mode: GodotLaunchMode; dryRun?: boolean | undefined },
    context: { projectRoot: string; godotPath: string | null; launchEnabled: boolean },
  ): Promise<ManagedLaunchOutput> {
    const dryRun = input.dryRun === true;
    const jobId = randomUUID();
    const logPath = join(await this.ensureLogDirectory(), `${jobId}.log`);
    let child: ManagedChild | null = null;
    let pid: number | null = null;
    const starter = this.starter;
    const runner = async (executablePath: string, options: GodotLaunchRunOptions) => {
      const result = await starter(executablePath, {
        argv: options.argv,
        cwd: options.cwd,
        env: options.env,
        logPath,
      });
      child = result.child;
      pid = result.pid;
      return { pid: result.pid, startupConfirmed: true as const };
    };
    const output = await launchGodot(input, {
      projectRoot: context.projectRoot,
      godotPath: context.godotPath,
      launchEnabled: context.launchEnabled,
      runner,
    });
    if (!output.launched || dryRun) {
      return {
        jobId: null,
        logPath: null,
        logCaptured: false,
        mode: output.mode,
        launchEnabled: output.launchEnabled,
        launched: output.launched,
        dryRun: output.dryRun,
        pid: output.pid,
        executablePath: output.executablePath,
        projectRoot: output.projectRoot,
        argv: output.argv,
        shell: false,
        detached: true,
        stdio: "log-file",
        startupConfirmed: output.startupConfirmed,
        runtimeVerified: false,
        projectCodeMayExecute: true,
        projectFilesMayBeWrittenByGodot: true,
        warnings: output.warnings,
      };
    }
    if (!child || pid === null) {
      throw new GodoMasterError("Godot process started without a tracked child process.", { code: "PROCESS_START_FAILED" });
    }
    const record = this.createJobRecord(jobId, pid, input.mode, context, output.executablePath, logPath, child);
    this.jobs.set(jobId, record);
    return {
      jobId,
      logPath,
      logCaptured: true,
      mode: output.mode,
      launchEnabled: output.launchEnabled,
      launched: output.launched,
      dryRun: output.dryRun,
      pid: output.pid,
      executablePath: output.executablePath,
      projectRoot: output.projectRoot,
      argv: output.argv,
      shell: false,
      detached: true,
      stdio: "log-file",
      startupConfirmed: output.startupConfirmed,
      runtimeVerified: false,
      projectCodeMayExecute: true,
      projectFilesMayBeWrittenByGodot: true,
      warnings: [...output.warnings, "Godot stdout and stderr are redirected to the job log file."],
    };
  }

  private createJobRecord(
    jobId: string,
    pid: number,
    mode: GodotLaunchMode,
    context: { projectRoot: string },
    executablePath: string,
    logPath: string,
    child: ManagedChild,
  ): JobRecord {
    let resolveExit!: () => void;
    const exitPromise = new Promise<void>((resolve) => {
      resolveExit = resolve;
    });
    const record: JobRecord = {
      jobId,
      pid,
      mode,
      projectRoot: context.projectRoot,
      executablePath,
      startedAt: new Date().toISOString(),
      status: "running",
      exitCode: null,
      signal: null,
      logPath,
      logBytes: 0,
      child,
      stopRequested: false,
      exitPromise,
      resolveExit,
    };
    child.once("exit", (exitCode, signal) => {
      record.exitCode = exitCode;
      record.signal = signal;
      record.status = record.stopRequested ? "stopped" : "exited";
      record.resolveExit();
    });
    child.once("error", () => {
      record.status = "unknown";
      record.resolveExit();
    });
    if (child.exitCode !== null && child.exitCode !== undefined) {
      record.exitCode = child.exitCode;
      record.status = "exited";
      record.resolveExit();
    }
    return record;
  }

  async list(): Promise<ManagedProcessSummary[]> {
    return Promise.all([...this.jobs.values()].map((job) => this.summary(job)));
  }

  async get(jobId: string): Promise<ManagedProcessSummary> {
    const job = this.jobs.get(jobId);
    if (!job) throw new GodoMasterError(`Unknown process job: ${jobId}`, { code: "NOT_FOUND" });
    return this.summary(job);
  }

  private async summary(job: JobRecord): Promise<ManagedProcessSummary> {
    let logBytes = 0;
    try {
      logBytes = (await stat(job.logPath)).size;
    } catch {
      // The log may not exist yet if the process failed before writing.
    }
    return {
      jobId: job.jobId,
      pid: job.pid,
      mode: job.mode,
      projectRoot: job.projectRoot,
      executablePath: job.executablePath,
      startedAt: job.startedAt,
      status: job.status,
      exitCode: job.exitCode,
      signal: job.signal,
      logPath: job.logPath,
      logBytes,
    };
  }

  async readLog(
    jobId: string,
    input: { offset?: number | undefined; maxChars?: number | undefined },
  ): Promise<ProcessLogOutput> {
    const job = this.jobs.get(jobId);
    if (!job) throw new GodoMasterError(`Unknown process job: ${jobId}`, { code: "NOT_FOUND" });
    let content: string;
    try {
      content = await readFile(job.logPath, "utf8");
    } catch (error) {
      if (isMissingFileError(error)) content = "";
      else throw error;
    }
    const offset = Math.max(0, Math.floor(input.offset ?? 0));
    const maxChars = Math.min(100_000, Math.max(1_000, Math.floor(input.maxChars ?? 30_000)));
    const slice = content.slice(offset);
    const returned = slice.slice(0, maxChars);
    const nextOffset = offset + returned.length;
    return {
      jobId,
      logPath: job.logPath,
      offset,
      content: returned,
      totalChars: content.length,
      truncated: nextOffset < content.length,
      ...(nextOffset < content.length ? { nextOffset } : {}),
    };
  }

  async stop(jobId: string, timeoutMs = 5_000): Promise<{ stopped: boolean; status: ManagedProcessStatus; summary: ManagedProcessSummary }> {
    const job = this.jobs.get(jobId);
    if (!job) throw new GodoMasterError(`Unknown process job: ${jobId}`, { code: "NOT_FOUND" });
    if (job.status !== "running") {
      return { stopped: false, status: job.status, summary: await this.summary(job) };
    }
    job.stopRequested = true;
    job.status = "stopping";
    let killed = false;
    try {
      killed = job.child.kill("SIGTERM");
    } catch {
      killed = false;
    }
    if (!killed) {
      job.status = "running";
      return { stopped: false, status: "running", summary: await this.summary(job) };
    }
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([
      job.exitPromise,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
    if (timer) clearTimeout(timer);
    const finalStatus = job.status as ManagedProcessStatus;
    return {
      stopped: finalStatus === "stopped",
      status: finalStatus,
      summary: await this.summary(job),
    };
  }
}

export function defaultManagedProcessStarter(): ManagedProcessStarter {
  return defaultStarter;
}
