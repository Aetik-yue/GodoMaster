import { GodoMasterError } from "../errors.js";
import { planFileSet, type WriteFileSpec, type WriteResult } from "../lib/safe-write.js";

export interface WriteCodeInput {
  files: WriteFileSpec[];
  dryRun?: boolean | undefined;
}

export interface WriteCodeOutput extends WriteResult {
  applied: boolean;
  warnings: string[];
}

export async function writeCode(
  root: string,
  input: WriteCodeInput,
  writesEnabled: boolean,
): Promise<WriteCodeOutput> {
  if (!writesEnabled) {
    throw new GodoMasterError("Project writes are disabled. Set GODOMASTER_ENABLE_WRITES=1.", { code: "WRITES_DISABLED" });
  }
  if (!Array.isArray(input.files)) {
    throw new GodoMasterError("files must be an array.", { code: "INVALID_INPUT" });
  }
  const result = await planFileSet(root, input.files, input.dryRun === true);
  return {
    ...result,
    applied: input.dryRun !== true,
    warnings: input.dryRun === true ? ["Dry run only; no files were written."] : [],
  };
}
