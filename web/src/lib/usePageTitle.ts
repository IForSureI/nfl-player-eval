import { useEffect } from 'react';

export const APP_NAME = 'Player Evaluation';

/** Each page names the browser tab, so history, bookmarks and screen readers can tell pages apart. */
export function usePageTitle(title: string | null | undefined) {
  useEffect(() => {
    document.title = title ? `${title}, ${APP_NAME}` : APP_NAME;
  }, [title]);
}
