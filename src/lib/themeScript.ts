// Server-safe: imported by the root layout, so no React hooks in this file.

export const THEME_STORAGE_KEY = "routelab-theme";

// Runs in <head> before first paint (see layout.tsx), so the saved choice is
// on <html> before anything renders. Light is the default, whatever the device
// prefers. The explicit `light` class stops the map wrapper's own detection
// from falling back to prefers-color-scheme.
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var d=document.documentElement;d.classList.add(t==="dark"?"dark":"light")}catch(e){document.documentElement.classList.add("light")}})()`;
