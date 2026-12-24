import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useApp } from '../context/AppContext';
import { openDialogCount, requestCloseTopDialog, subscribeToDialogStack } from '../hooks/useDialog';
import { buildDiscoveryQuery, HOME_ROUTE, routePath, type AppRoute } from '../utils/appRoutes';
import {
  flatmatePageMeta,
  listingPageMeta,
  setPageMeta,
  unavailablePageMeta,
} from '../utils/pageMeta';
import { reconcile, startHistorySync } from './historySync';
import { routeStatusCopy } from './routeStatusCopy';

/**
 * Connects the app's state to the browser's history and to the page's title and tags.
 * Renders nothing. Without it (a test that renders one component) the address is never
 * touched.
 */
export function HistoryBridge(): null {
  const app = useApp();
  const { selectedProperty, selectedFlatmate, routeLookup } = app;
  const route: AppRoute = selectedProperty
    ? { kind: 'listing', id: selectedProperty.id }
    : selectedFlatmate
      ? { kind: 'flatmate', id: selectedFlatmate.id }
      : (routeLookup?.route ?? HOME_ROUTE);

  const latest = useRef({ app, route });
  latest.current = { app, route };

  useEffect(
    () =>
      startHistorySync({
        level: () => Math.max(openDialogCount(), latest.current.route.kind === 'home' ? 0 : 1),
        dialogs: openDialogCount,
        route: () => latest.current.route,
        homeQuery: (search) => {
          const { activeTab, filters } = latest.current.app;
          return buildDiscoveryQuery({ tab: activeTab, filters }, search);
        },
        isDeadPath: (path) => latest.current.app.isDeadRoutePath(path),
        // Marked urgent, so React applies them in the microtask that follows.
        showRoute: (next) => flushSync(() => latest.current.app.showRoute(next)),
        closeTopDialog: () =>
          flushSync(() => {
            requestCloseTopDialog();
          }),
      }),
    [],
  );

  // After every change, once the dialogs have settled (one can be replaced by another
  // inside a single update), history is compared with what is on screen.
  const queued = useRef(false);
  const schedule = useRef(() => {
    if (queued.current) return;
    queued.current = true;
    queueMicrotask(() => {
      queued.current = false;
      reconcile();
    });
  }).current;
  useEffect(() => schedule());
  useEffect(() => subscribeToDialogStack(schedule), [schedule]);

  const path = routePath(route);
  const lookupStatus = routeLookup?.status;
  useEffect(() => {
    if (route.kind === 'home') setPageMeta(null);
    else if (selectedProperty) setPageMeta(listingPageMeta(selectedProperty));
    else if (selectedFlatmate) setPageMeta(flatmatePageMeta(selectedFlatmate.id));
    else if (lookupStatus) {
      setPageMeta(unavailablePageMeta(path, routeStatusCopy(route.kind, lookupStatus).title));
    }
    // `path` stands for the route; the objects only matter through their identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, selectedProperty, selectedFlatmate, lookupStatus]);

  return null;
}
