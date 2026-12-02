import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DATA_DIR = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.mirageai'), 'MirageAI');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings-v2.json');

export const DEFAULT_SETTINGS = {
  theme: 'frosted', // 'frosted' (暖白纸感) | 'dark' (哑光墨黑)
  overlayEnabled: true,
  bossKeyHidden: false,
  activeThemeId: 'preset:claude-amber',
  clientOpacityPct: 86, // 62..96
  stageDimPct: 28, // 0..82
  wallpaperBlur: 0, // 0..24 (0 = crisp & zero GPU blur cost)
  glassBlur: 16, // 0..36
  domainBurstEnabled: true,
  autoAccentBorder: true,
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
    terminal: true,
    gemini: true,
    deepseek: true,
  },
  customPaths: {},
};

export function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      return {
        ...DEFAULT_SETTINGS,
        ...raw,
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
