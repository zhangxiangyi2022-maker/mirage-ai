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
    pickMedia: async () => '',
    pickAppExe: async () => '',
    windowControl: async () => true,
    onState: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}
