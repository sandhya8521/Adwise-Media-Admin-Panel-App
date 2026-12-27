/**
 * Preview mode: shows invented sample data for UI review.
 *
 * Rules:
 * 1. Real data always wins. Sample rows appear only when there is nothing real to show.
 * 2. Default: ON with `npm run dev`, OFF in a production build.
 *    Override the default with VITE_PREVIEW_MODE=true or false.
 * 3. The top bar switch overrides the default for this browser.
 */
import { useEffect, useState, useSyncExternalStore } from "react";

const KEY = "admin-preview-mode";
const env = import.meta.env.VITE_PREVIEW_MODE;
const DEFAULT_ON = env === "true" ? true : env === "false" ? false : Boolean(import.meta.env.DEV);

const listeners = new Set();

const read = () => {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === null ? DEFAULT_ON : stored === "on";
  } catch {
    return DEFAULT_ON;
  }
};

let current = read();

export const setPreviewMode = (on) => {
  current = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Storage unavailable: the choice lasts until reload.
  }
  listeners.forEach((listener) => listener());
};

export const usePreviewMode = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current
  );

/**
 * Rows for one view. None of these views has a backend endpoint yet. When one
 * exists, pass it as `load` (a stable function returning a promise of rows).
 */
export const useResource = (sample, load) => {
  const preview = usePreviewMode();
  const [state, setState] = useState({ rows: [], loading: true, isSample: false, error: "" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer;
    const done = (next) => !cancelled && setState({ loading: false, error: "", ...next });
    const fallback = (error = "") =>
      done(preview ? { rows: sample, isSample: true } : { rows: [], isSample: false, error });

    setState((previous) => ({ ...previous, loading: true }));

    if (load) {
      load().then(
        (rows) => (rows?.length ? done({ rows, isSample: false }) : fallback()),
        (error) => fallback(error.message || "Unable to load data.")
      );
    } else {
      timer = setTimeout(fallback, 250); // lets the loading state be reviewed
    }

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sample, load, preview, attempt]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
};
