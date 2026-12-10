export const POSIX_INLINE_COMMAND_FLAGS = new Set(["-lc", "-c", "--command"]);

// PowerShell binds unique prefixes and the documented `ec` alias, and it accepts
// `-`, `--`, and `/` switch spellings. Colon form (`-ec:payload`) is one argv token.
function expandPowerShellSwitchForms(name: string, minimumLength: number): string[] {
  const forms: string[] = [];
  for (let length = minimumLength; length <= name.length; length += 1) {
    const prefix = name.slice(0, length);
    forms.push(`-${prefix}`, `--${prefix}`, `/${prefix}`);
  }
  return forms;
}

export const POWERSHELL_INLINE_COMMAND_FLAGS = new Set([
  "-c",
  "-command",
  "--command",
  ...expandPowerShellSwitchForms("encodedcommand", 1),
  ...expandPowerShellSwitchForms("ec", 2),
]);

function matchInlineCommandFlag(
  token: string,
  flags: ReadonlySet<string>,
): { attachedValue: string | null } | null {
  const lower = token.toLowerCase();
  const colonIndex = token.indexOf(":");
  const flag = colonIndex > 0 ? lower.slice(0, colonIndex) : lower;
  if (!flags.has(flag)) {
    return null;
  }
  if (colonIndex === -1) {
    return { attachedValue: null };
  }
  const attachedValue = token.slice(colonIndex + 1).trim();
  return { attachedValue: attachedValue.length > 0 ? attachedValue : null };
}

export function resolveInlineCommandMatch(
  argv: string[],
  flags: ReadonlySet<string>,
  options: { allowCombinedC?: boolean } = {},
): { command: string | null; valueTokenIndex: number | null } {
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i]?.trim();
    if (!token) {
      continue;
    }
    const lower = token.toLowerCase();
    if (lower === "--") {
      break;
    }
    // POSIX combined-option parsing stays on the historical path. Colon-attached
    // values are a PowerShell parameter spelling (`-ec:payload`).
    if (!options.allowCombinedC) {
      const matchedFlag = matchInlineCommandFlag(token, flags);
      if (matchedFlag) {
        if (matchedFlag.attachedValue) {
          return { command: matchedFlag.attachedValue, valueTokenIndex: i };
        }
        const valueTokenIndex = i + 1 < argv.length ? i + 1 : null;
        const command = argv[i + 1]?.trim();
        return { command: command ? command : null, valueTokenIndex };
      }
    } else if (flags.has(lower)) {
      const valueTokenIndex = i + 1 < argv.length ? i + 1 : null;
      const command = argv[i + 1]?.trim();
      return { command: command ? command : null, valueTokenIndex };
    }
    if (options.allowCombinedC && /^-[^-]*c[^-]*$/i.test(token)) {
      const commandIndex = lower.indexOf("c");
      const inline = token.slice(commandIndex + 1).trim();
      if (inline) {
        return { command: inline, valueTokenIndex: i };
      }
      const valueTokenIndex = i + 1 < argv.length ? i + 1 : null;
      const command = argv[i + 1]?.trim();
      return { command: command ? command : null, valueTokenIndex };
    }
  }
  return { command: null, valueTokenIndex: null };
}
