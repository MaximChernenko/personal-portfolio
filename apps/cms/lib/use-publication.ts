"use client";

// The publication statuses on a page (story 9.12): one read on arrival,
// then the polling rule of publish-flow.ts, and the changes a refresh found,
// for the page's announcement: the live items' statuses and, since story
// 12.1, the Unpublished items' removals. Statuses are only ever the API's latest
// answer: nothing is kept from an earlier read except to compare with it.
import type {
  PublicationItem,
  RemovalItem,
  SitePublication,
} from "@portfolio/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { readPublication, rebuildSite } from "./api";
import {
  POLL_INTERVAL_MS,
  shouldPoll,
  statusChanges,
  type StatusChange,
} from "./publish-flow";
import { removalChanges } from "./removal-flow";

export type PublicationState =
  | { readonly kind: "loading" }
  /** The API answered: these are the statuses now. */
  | { readonly kind: "ready"; readonly publication: SitePublication }
  /** The API could not be read: every live item is Status unavailable. */
  | { readonly kind: "unavailable" };

export interface Publication {
  readonly state: PublicationState;
  /**
   * Reads again after an Owner action (Publish), which reopens the polling
   * window; shows nothing until it answers; resolves once the state is
   * current.
   */
  refresh(): Promise<void>;
  /** [Rebuild site]: one request; `false` when it did not answer. */
  rebuild(): Promise<boolean>;
}

const itemsOf = (state: PublicationState): readonly PublicationItem[] | null =>
  state.kind === "ready" ? state.publication.items : null;

const removalsOf = (state: PublicationState): readonly RemovalItem[] | null =>
  state.kind === "ready" ? state.publication.removals : null;

/**
 * `ids()` names the items whose changes the page announces; `onChanges`
 * receives the changes a poll (never an Owner action) found.
 */
export function usePublication(
  ids: () => readonly string[],
  onChanges: (changes: readonly StatusChange[]) => void,
): Publication {
  const [state, setState] = useState<PublicationState>({ kind: "loading" });
  const latest = useRef<PublicationState>(state);
  // When the polling window opened: the first read, or the last action.
  const since = useRef(0);
  const idsRef = useRef(ids);
  const onChangesRef = useRef(onChanges);
  useEffect(() => {
    idsRef.current = ids;
    onChangesRef.current = onChanges;
  });
  // Answers that arrive after a newer request started are dropped.
  const generation = useRef(0);
  const [visible, setVisible] = useState(true);

  const apply = useCallback((next: PublicationState, announce: boolean) => {
    const previous = latest.current;
    latest.current = next;
    setState(next);
    if (announce && previous.kind !== "loading") {
      const ids = idsRef.current();
      const changes = [
        ...statusChanges(itemsOf(previous), itemsOf(next), ids),
        ...removalChanges(removalsOf(previous), removalsOf(next), ids),
      ];
      if (changes.length > 0) onChangesRef.current(changes);
    }
  }, []);

  const load = useCallback(
    async (announce: boolean) => {
      generation.current += 1;
      const mine = generation.current;
      const result = await readPublication();
      if (mine !== generation.current) return;
      apply(
        result.kind === "ok"
          ? { kind: "ready", publication: result.data }
          : { kind: "unavailable" },
        announce,
      );
    },
    [apply],
  );

  useEffect(() => {
    since.current = Date.now();
    void load(false);
  }, [load]);

  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (
      state.kind === "loading" ||
      !shouldPoll(
        state.kind === "ready"
          ? [...state.publication.items, ...state.publication.removals]
          : null,
        since.current,
        Date.now(),
        visible,
      )
    ) {
      return;
    }
    const timer = window.setTimeout(() => void load(true), POLL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [state, visible, load]);

  const refresh = useCallback(async () => {
    since.current = Date.now();
    // The previous status no longer describes the item (a Publish changed
    // it): nothing is shown until the API answers.
    apply({ kind: "loading" }, false);
    await load(false);
  }, [apply, load]);

  const rebuild = useCallback(async () => {
    since.current = Date.now();
    generation.current += 1;
    const mine = generation.current;
    const result = await rebuildSite();
    if (mine !== generation.current) return result.kind === "ok";
    if (result.kind === "ok") {
      apply({ kind: "ready", publication: result.data }, false);
      return true;
    }
    // Whether it dispatched is the API's to say: read the statuses again.
    await load(false);
    return false;
  }, [apply, load]);

  return { state, refresh, rebuild };
}
