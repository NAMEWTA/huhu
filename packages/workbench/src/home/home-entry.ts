import { deferredUi } from "@huhu/ui/deferred";

const surface = () => import("./HomeModule.js");
const home = deferredUi("工作台首页", () => surface().then(({ HomeModule }) => HomeModule));

// Public views remain available to callers; the session-independent code is
// cached. Endpoint, registry, drafts and presentation state never enter this cache.
export const HomeModule = home.component;
export const preloadHomeModule = home.preload;
export const MetricsCard = deferredUi("首页指标", () => surface().then(({ MetricsCard }) => MetricsCard)).component;
