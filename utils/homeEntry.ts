/**
 * Stage 4 home entry switch, independent of the server's ATHENA_TRANSPORT.
 *
 * - 'athena' (default): the unified Athena experience lives at `/`, and the
 *   old `/assistant` address redirects there so bookmarks keep working.
 * - 'legacy': brings back the previous home page at `/`, with Athena on
 *   `/assistant`, exactly as before Stage 4.
 *
 * To roll back without a code change, set VITE_HOME_ENTRY=legacy in the
 * deployment's environment and redeploy (Vite reads it at build time).
 */
export type HomeEntry = 'athena' | 'legacy';

export const resolveHomeEntry = (value: string | undefined): HomeEntry =>
  value?.trim().toLowerCase() === 'legacy' ? 'legacy' : 'athena';

export const HOME_ENTRY: HomeEntry = resolveHomeEntry(import.meta.env.VITE_HOME_ENTRY);

/** Where Athena lives for the current home entry. */
export const athenaPathFor = (entry: HomeEntry): string => (entry === 'athena' ? '/' : '/assistant');
