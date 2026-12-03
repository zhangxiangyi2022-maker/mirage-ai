import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DATA_DIR = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.mirageai'), 'MirageAI');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings-v2.json');

export const DEFAULT_SETTINGS = {
  theme: 'frosted', // 'frosted' (暖白纸感) | 'dark' (哑光墨黑)
  previewAppDark: true, // Preview target app in dark or light mode
  overlayEnabled: true,
  bossKeyHidden: false,
  activeThemeId: '',
  bgStrengthPct: 15, // 5..38 — restrained, whisper-quiet under-DOM background
  wallpaperBlur: 2, // 0..16
  videoMuted: true,
  pauseOnBlur: true,
  enabledAppIds: {
    claude: true,
    codex: true,
    antigravity: true,
    cursor: true,
    windsurf: true,
    trae: true,
    vscode: true,
  },
  customPaths: {},
  customMediaPaths: [],
};

export function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      const strength = Math.max(5, Math.min(38, Number(raw.bgStrengthPct ?? 15)));
      return {
        ...DEFAULT_SETTINGS,
        ...raw,
        bgStrengthPct: strength,
        enabledAppIds: { ...DEFAULT_SETTINGS.enabledAppIds, ...(raw.enabledAppIds || {}) },
        customPaths: { ...DEFAULT_SETTINGS.customPaths, ...(raw.customPaths || {}) },
      };
    }
  } catch {}
  return structuredClone(DEFAULT_SETTINGS);
}

export function saveSettings(next) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${SETTINGS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmp, SETTINGS_FILE);
  } catch {}
  return next;
}
