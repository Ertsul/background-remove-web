(function() {
  'use strict';
  console.log('[Polyfill] EXTREME MODE ACTIVATED');
  
  try {
    const URLObj = typeof window !== 'undefined' && window.URL ? window.URL : 
                   typeof URL !== 'undefined' ? URL : null;
    
    if (URLObj && typeof URLObj.createObjectURL === 'function') {
      const createFn = URLObj.createObjectURL.bind(URLObj);
      const revokeFn = URLObj.revokeObjectURL.bind(URLObj);
      
      Object.defineProperty(self, 'createObjectURL', {
        value: createFn,
        writable: true,
        configurable: true,
        enumerable: true
      });
      console.log('[Polyfill] Forced createObjectURL onto self');
      
      Object.defineProperty(self, 'revokeObjectURL', {
        value: revokeFn,
        writable: true,
        configurable: true,
        enumerable: true
      });
      console.log('[Polyfill] Forced revokeObjectURL onto self');
      
      if (typeof window !== 'undefined') {
        if (!(window as any).createObjectURL) (window as any).createObjectURL = createFn;
        if (!(window as any).revokeObjectURL) (window as any).revokeObjectURL = revokeFn;
      }
      
      if (typeof globalThis !== 'undefined') {
        if (!(globalThis as any).createObjectURL) (globalThis as any).createObjectURL = createFn;
        if (!(globalThis as any).revokeObjectURL) (globalThis as any).revokeObjectURL = revokeFn;
      }
    } else {
      console.error('[Polyfill] URL.createObjectURL not found!');
    }
  } catch (e) {
    console.error('[Polyfill] Error applying extreme polyfill:', e);
  }
})();

export {};
