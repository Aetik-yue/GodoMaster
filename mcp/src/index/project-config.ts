export interface ProjectSetting {
  section: string;
  key: string;
  value: string;
  line: number;
}

export interface ProjectConfigSummary {
  settings: ProjectSetting[];
  configVersion: number | null;
  minimumEngineVersion: string | null;
  renderer: string | null;
}

function stripConfigComment(line: string): string {
  let quote = "";
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if ((character === '"' || character === "'") && line[index - 1] !== "\\") {
      if (!quote) quote = character;
      else if (quote === character) quote = "";
    }
    if (!quote && (character === ";" || character === "#")) return line.slice(0, index);
  }
  return line;
}

export function parseProjectConfig(content: string): ProjectSetting[] {
  const settings: ProjectSetting[] = [];
  let section = "";
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = stripConfigComment(lines[index] ?? "").trim();
    if (!line) continue;
    const sectionMatch = line.match(/^\[([^\]]+)\]$/);
    if (sectionMatch) {
      section = (sectionMatch[1] ?? "").trim();
      continue;
    }
    const settingMatch = line.match(/^([^=]+?)\s*=\s*(.*)$/);
    if (!settingMatch) continue;
    const key = (settingMatch[1] ?? "").trim();
    let value = (settingMatch[2] ?? "").trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    settings.push({ section, key, value, line: index + 1 });
  }
  return settings;
}

export function findProjectSetting(
  settings: ProjectSetting[],
  section: string,
  key: string,
): ProjectSetting | undefined {
  return (
    settings.find((setting) => setting.section === section && setting.key === key) ??
    settings.find((setting) => setting.section === "" && setting.key === `${section}/${key}`) ??
    settings.find((setting) => setting.key === `${section}/${key}`)
  );
}

export function summarizeProjectConfig(content: string): ProjectConfigSummary {
  const settings = parseProjectConfig(content);
  const rawConfigVersion = findProjectSetting(settings, "", "config_version")?.value;
  const configVersion = rawConfigVersion && /^\d+$/.test(rawConfigVersion)
    ? Number(rawConfigVersion)
    : null;
  const features = findProjectSetting(settings, "application", "config/features")?.value ?? "";
  const minimumEngineVersion = features.match(/(?:^|[(",\s])(\d+\.\d+(?:\.\d+)?)(?=["),\s]|$)/)?.[1] ?? null;
  const renderer = findProjectSetting(settings, "rendering", "renderer/rendering_method")?.value ?? null;
  return { settings, configVersion, minimumEngineVersion, renderer };
}
