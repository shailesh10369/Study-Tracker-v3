// Node 26 can install an unavailable process-global Storage getter ahead of jsdom.
if (typeof window !== 'undefined') {
  const storage = document.createElement('iframe');
  document.body.appendChild(storage);
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage.contentWindow!.localStorage,
    configurable: true,
  });
}
