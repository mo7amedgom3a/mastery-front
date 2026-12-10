"use client";

import { useState } from "react";

/**
 * Loads the saved content into a studio's local state once it is ready, then again only when the expert takes a
 * version someone else saved (the assistant): `reload()` bumps `editorKey`, which rebuilds the uncontrolled
 * BlockNote editor. The expert's own autosaves never reload the editor.
 *
 * When the assistant saves while nothing is unsaved here, its version is taken at once.
 */
export function useStudioSource<T>({
  ready,
  source,
  toState,
  incoming,
  unsaved,
  acceptIncoming,
}: {
  ready: boolean;
  source: unknown;
  toState: (source: unknown) => T;
  incoming: boolean;
  unsaved: boolean;
  acceptIncoming: () => void;
}) {
  const [value, setValue] = useState<T | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [loaded, setLoaded] = useState(false);

  if (ready && !loaded) {
    setLoaded(true);
    setValue(toState(source));
    setEditorKey((key) => key + 1);
  }

  const reload = () => {
    acceptIncoming();
    setValue(toState(source));
    setEditorKey((key) => key + 1);
  };

  if (loaded && incoming && !unsaved) reload();

  return { value, setValue, editorKey: String(editorKey), reload };
}
