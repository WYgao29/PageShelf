import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { parseRoute, serializeRoute, type Route } from "../../shared/routes.js";
export { parseRoute, serializeRoute };
export type { Route };

type RouterValue = {
  route: Route;
  navigate: (patch: Partial<Route>, replace?: boolean) => void;
  openMatch: (patch: Partial<Route>) => void;
  jumpRequest: Partial<Route> | null;
};
const Router = createContext<RouterValue | null>(null);
function initialRoute() {
  if (location.hash.startsWith("#/")) return parseRoute(location.hash);
  try { return parseRoute(localStorage.getItem("ui.route") || "/"); } catch { return parseRoute(); }
}
export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState(initialRoute);
  const [jumpRequest, setJumpRequest] = useState<Partial<Route> | null>(null);
  useEffect(() => {
    const restore = () => { setJumpRequest(null); setRoute(parseRoute(location.hash)); };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => { window.removeEventListener("popstate", restore); window.removeEventListener("hashchange", restore); };
  }, []);
  useEffect(() => {
    const serialized = serializeRoute(route);
    if (!location.hash.startsWith("#/")) history.replaceState(null, "", "#" + serialized);
    try { localStorage.setItem("ui.route", serialized); } catch { /* 设置不可写时仍可浏览。 */ }
    window.dispatchEvent(new Event("pageshelf-route"));
  }, [route]);
  const navigate = useCallback((patch: Partial<Route>, replace = false) => {
    setJumpRequest(null);
    setRoute(current => {
      const changed = patch.item !== undefined && patch.item !== current.item;
      const next = parseRoute(serializeRoute({ ...current, ...(changed ? { fileId: undefined } : {}), ...patch }));
      const serialized = serializeRoute(next);
      if (serializeRoute(current) === serialized) return current;
      history[replace ? "replaceState" : "pushState"](null, "", "#" + serialized);
      return next;
    });
  }, []);
  const openMatch = useCallback((patch: Partial<Route>) => {
    navigate(patch);
    // Never serialize this one-shot intent. History and restart restore scroll.
    setJumpRequest(patch);
  }, [navigate]);
  return <Router.Provider value={{ route, navigate, openMatch, jumpRequest }}>{children}</Router.Provider>;
}
export function useRoute() {
  const context = useContext(Router);
  if (!context) throw new Error("路由不可用");
  return context;
}
