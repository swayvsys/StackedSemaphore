/**
 * Pure JS ANSI escape sequence parser & Ansible log highlighter.
 * Converts SGR escape codes (\x1b[...m) into styled segments keyed into ANSI_COLORS.
 */

const ANSI_STRIP_REGEX =
  /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[@-Z\\-_]/g;

const ANSI_SGR_REGEX = /\x1b\[([0-9;]*)m/g;

const FG_CODE_MAP = {
  30: 'black',
  31: 'red',
  32: 'green',
  33: 'yellow',
  34: 'blue',
  35: 'magenta',
  36: 'cyan',
  37: 'white',
  90: 'brightBlack',
  91: 'brightRed',
  92: 'brightGreen',
  93: 'brightYellow',
  94: 'brightBlue',
  95: 'brightMagenta',
  96: 'brightCyan',
  97: 'brightWhite',
};

function map256Color(index) {
  if (index < 0 || Number.isNaN(index)) return null;
  const standard = [
    'black',
    'red',
    'green',
    'yellow',
    'blue',
    'magenta',
    'cyan',
    'white',
    'brightBlack',
    'brightRed',
    'brightGreen',
    'brightYellow',
    'brightBlue',
    'brightMagenta',
    'brightCyan',
    'brightWhite',
  ];
  if (index < 16) return standard[index];
  if (index >= 232) return index < 244 ? 'brightBlack' : 'white';
  // Approximate 6x6x6 cube (16..231) to semantic base colors
  const cube = index - 16;
  const r = Math.floor(cube / 36);
  const g = Math.floor((cube % 36) / 6);
  const b = cube % 6;
  if (r >= 4 && g <= 2 && b <= 2) return 'red';
  if (g >= 4 && r <= 2 && b <= 2) return 'green';
  if (r >= 4 && g >= 3 && b <= 2) return 'yellow';
  if (b >= 4 && r <= 2 && g <= 2) return 'blue';
  if (r >= 3 && b >= 3 && g <= 2) return 'magenta';
  if (g >= 3 && b >= 3 && r <= 2) return 'cyan';
  return 'white';
}

const ERROR_PATTERNS = [
  /\bfatal:/i,
  /\bFAILED!/,
  /\bERROR!/,
  /\bUNREACHABLE!/i,
  /\bfailed=[1-9]\d*/i,
  /\bunreachable=[1-9]\d*/i,
  /\bTraceback \(most recent call last\)/i,
  /\bException:/,
  /\berror:/i,
];

const WARNING_PATTERNS = [
  /\[WARNING\]/i,
  /\bDEPRECATION WARNING\b/i,
  /\bWARN:/i,
  /\bWARNING:/i,
];

export function stripAnsi(input) {
  if (input === null || input === undefined) return '';
  return String(input).replace(ANSI_STRIP_REGEX, '');
}

export function isErrorOrWarningLine(rawLine) {
  const plain = stripAnsi(rawLine);
  if (!plain.trim()) return false;

  for (const regex of WARNING_PATTERNS) {
    if (regex.test(plain)) return true;
  }
  for (const regex of ERROR_PATTERNS) {
    if (regex.test(plain)) return true;
  }
  return false;
}

function detectAnsibleSeverity(plainText) {
  if (!plainText) return { severity: 'normal', colorKey: null, bold: false };

  for (const regex of ERROR_PATTERNS) {
    if (regex.test(plainText)) {
      return { severity: 'error', colorKey: 'error', bold: true };
    }
  }
  for (const regex of WARNING_PATTERNS) {
    if (regex.test(plainText)) {
      return { severity: 'warning', colorKey: 'warning', bold: false };
    }
  }
  if (/^\s*changed:/i.test(plainText) || /\bchanged=[1-9]\d*/i.test(plainText)) {
    return { severity: 'changed', colorKey: 'changed', bold: false };
  }
  if (/^\s*ok:/i.test(plainText)) {
    return { severity: 'ok', colorKey: 'ok', bold: false };
  }
  if (/^\s*(skipping|included):/i.test(plainText)) {
    return { severity: 'info', colorKey: 'info', bold: false };
  }
  if (/^\s*(PLAY\s+\[|TASK\s+\[|RUNNING HANDLER\s+\[|PLAY RECAP\b)/i.test(plainText)) {
    return { severity: 'header', colorKey: 'header', bold: true };
  }
  return { severity: 'normal', colorKey: null, bold: false };
}

/**
 * Parses a single log line into ANSI-colored text segments.
 * If the line has no explicit ANSI color codes, applies Ansible semantic fallback styling.
 */
export function parseAnsiLine(rawLine) {
  const input = rawLine === null || rawLine === undefined ? '' : String(rawLine);
  const plainText = stripAnsi(input);
  const semantic = detectAnsibleSeverity(plainText);

  const segments = [];
  let hasExplicitAnsiColor = false;
  let state = {
    colorKey: null,
    bold: false,
    dim: false,
  };

  let lastIndex = 0;
  ANSI_SGR_REGEX.lastIndex = 0;
  let match;

  while ((match = ANSI_SGR_REGEX.exec(input)) !== null) {
    const chunk = input.slice(lastIndex, match.index);
    if (chunk) {
      segments.push({
        text: stripAnsi(chunk),
        colorKey: state.colorKey,
        bold: state.bold,
        dim: state.dim,
      });
    }

    const rawParams = match[1];
    const codes = rawParams === '' ? [0] : rawParams.split(';').map((p) => Number(p) || 0);

    for (let i = 0; i < codes.length; i += 1) {
      const code = codes[i];
      if (code === 0) {
        state = { colorKey: null, bold: false, dim: false };
      } else if (code === 1) {
        state = { ...state, bold: true };
      } else if (code === 2) {
        state = { ...state, dim: true };
      } else if (code === 22) {
        state = { ...state, bold: false, dim: false };
      } else if (code === 39) {
        state = { ...state, colorKey: null };
      } else if (FG_CODE_MAP[code]) {
        hasExplicitAnsiColor = true;
        state = { ...state, colorKey: FG_CODE_MAP[code] };
      } else if (code === 38 && codes[i + 1] === 5 && i + 2 < codes.length) {
        const mapped = map256Color(codes[i + 2]);
        if (mapped) {
          hasExplicitAnsiColor = true;
          state = { ...state, colorKey: mapped };
        }
        i += 2;
      } else if (code === 38 && codes[i + 1] === 2 && i + 4 < codes.length) {
        // Ignore 24-bit RGB sequences gracefully while advancing index
        i += 4;
      }
    }

    lastIndex = match.index + match[0].length;
  }

  const tail = input.slice(lastIndex);
  if (tail) {
    segments.push({
      text: stripAnsi(tail),
      colorKey: state.colorKey,
      bold: state.bold,
      dim: state.dim,
    });
  }

  // Fallback to semantic Ansible highlighting when the line has no ANSI foreground colors
  if (!hasExplicitAnsiColor && semantic.colorKey) {
    return {
      plainText,
      severity: semantic.severity,
      segments: [
        {
          text: plainText,
          colorKey: semantic.colorKey,
          bold: semantic.bold,
          dim: false,
        },
      ],
    };
  }

  if (segments.length === 0) {
    return {
      plainText: '',
      severity: 'normal',
      segments: [{ text: '', colorKey: null, bold: false, dim: false }],
    };
  }

  return {
    plainText,
    severity: semantic.severity,
    segments,
  };
}
