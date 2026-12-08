export type GodoMasterErrorCode =
  | "INVALID_INPUT"
  | "UNKNOWN_REFERENCE"
  | "UNKNOWN_TEMPLATE"
  | "PATH_FORBIDDEN"
  | "NOT_FOUND"
  | "IO_ERROR"
  | "PROJECT_ROOT_REQUIRED"
  | "PROJECT_ROOT_NOT_ALLOWED"
  | "WRITES_DISABLED"
  | "WRITE_CONFLICT"
  | "WRITE_LIMIT_EXCEEDED"
  | "WRITE_ROLLBACK_FAILED"
  | "PROCESS_LAUNCH_DISABLED"
  | "PROCESS_START_FAILED"
  | "ENGINE_EXECUTION_DISABLED"
  | "TEST_RUNNER_NOT_FOUND"
  | "EDITOR_BRIDGE_DISABLED"
  | "EDITOR_BRIDGE_UNAVAILABLE"
  | "EDITOR_BRIDGE_ERROR"
  | "INTERNAL_ERROR";

export interface GodoMasterErrorOptions {
  code: GodoMasterErrorCode;
  retryable?: boolean;
  details?: Record<string, unknown>;
  cause?: unknown;
}

export class GodoMasterError extends Error {
  readonly code: GodoMasterErrorCode;
  readonly retryable: boolean;
  readonly details: Record<string, unknown> | undefined;

  constructor(message: string, options: GodoMasterErrorOptions) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "GodoMasterError";
    this.code = options.code;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
  }
}

function errorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string") {
    return error.code;
  }
  return undefined;
}

export function toGodoMasterError(error: unknown): GodoMasterError {
  if (error instanceof GodoMasterError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const code = errorCode(error);
  if (code === "EACCES" || code === "EPERM" || code === "ELOOP" || code === "EIO") {
    return new GodoMasterError(message, { code: "IO_ERROR", retryable: true, details: { cause: code }, cause: error });
  }
  if (code === "ENOENT" || code === "ENOTDIR") {
    return new GodoMasterError(message, { code: "NOT_FOUND", details: { cause: code }, cause: error });
  }
  if (/unknown reference|unknown section/i.test(message)) {
    return new GodoMasterError(message, { code: "UNKNOWN_REFERENCE", cause: error });
  }
  if (/unknown code template/i.test(message)) {
    return new GodoMasterError(message, { code: "UNKNOWN_TEMPLATE", cause: error });
  }
  if (/project root is required/i.test(message)) {
    return new GodoMasterError(message, { code: "PROJECT_ROOT_REQUIRED", cause: error });
  }
  if (/blocked path|escapes the allowed root|escapes GODOMASTER_PROJECT_ROOT/i.test(message)) {
    return new GodoMasterError(message, { code: "PATH_FORBIDDEN", cause: error });
  }
  if (/does not exist|not found|missing/i.test(message)) {
    return new GodoMasterError(message, { code: "NOT_FOUND", cause: error });
  }
  if (/must be|invalid|required when|positive finite|absolute path|unknown lifecycle stage/i.test(message)) {
    return new GodoMasterError(message, { code: "INVALID_INPUT", cause: error });
  }
  return new GodoMasterError(message, { code: "INTERNAL_ERROR", cause: error });
}

export function errorPayload(error: unknown): Record<string, unknown> {
  const normalized = toGodoMasterError(error);
  return {
    schemaVersion: 1,
    error: {
      code: normalized.code,
      message: normalized.message,
      retryable: normalized.retryable,
      ...(normalized.details ? { details: normalized.details } : {}),
    },
  };
}
