if (typeof window !== 'undefined' && !window.mirage) {
  const listeners = new Set();
  try {
    const es = new EventSource('/api/events');
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        for (const fn of listeners) fn(data);
      } catch {}
    };
  } catch {}

  const post = async (url, body = {}) => {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return r.json();
  };

  window.mirage = {
    getState: () => fetch('/api/state').then((r) => r.json()),
    updateSettings: (patch) => post('/api/settings', patch),
    triggerBurst: async () => true,
    launchApp: (appId, withCdp = true) => post('/api/launch', { appId, withCdp }),
    injectCdp: (appId = 'all') => post('/api/inject', { appId }),
    revertAll: () => post('/api/revert', {}),
    pickMedia: () =>
      new Promise((resolve) => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.mp4,.webm,.mov,.m4v,.png,.jpg,.jpeg,.webp,.gif';
        inp.onchange = async () => {
          const f = inp.files?.[0];
          if (!f) return resolve('');
          const saved = await window.mirage.importDroppedFile(f);
          resolve(saved || '');
        };
        inp.click();
      }),
    importMediaPath: (filePath) => post('/api/import-media', { filePath }).then((r) => r?.filePath || ''),
    importDroppedFile: (file) =>
      new Promise((resolve) => {
        if (!file) return resolve('');
        const reader = new FileReader();
        reader.onload = async () => {
          const b64 = String(reader.result || '').split(',')[1] || '';
          const r = await post('/api/import-media', { fileName: file.name, dataBase64: b64 });
          resolve(r?.filePath || '');
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      }),
    getDroppedFilePath: (file) => file?.path || '',
    pickAppExe: async () => '',
    windowControl: async () => true,
    onState: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}
