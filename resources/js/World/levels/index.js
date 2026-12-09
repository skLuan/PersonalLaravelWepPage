import { PortfolioLevel } from "./PortfolioLevel.js";
import { BlogLevel } from "./BlogLevel.js";
import { HomeLevel } from "./HomeLevel.js";
import { LabLevel } from "./LabLevel.js";

/** Every level by id. Add new pages here. */
const levels = {
    [PortfolioLevel.id]: PortfolioLevel,
    [BlogLevel.id]: BlogLevel,
    [HomeLevel.id]: HomeLevel,
    // The ecosystem lab: only by id (data-level="lab"), never by URL.
    [LabLevel.id]: LabLevel,
};

const defaultLevel = PortfolioLevel;

/**
 * Pick the level for a page: an explicit id (e.g. data-level on the canvas
 * container) wins, otherwise the URL path decides.
 */
function levelFor({ id = null, pathname = "/" } = {}) {
    if (id && levels[id]) return levels[id];
    const path = pathname.toLowerCase();
    if (path.includes("/blog")) return BlogLevel;
    if (path.includes("/portfolio")) return PortfolioLevel;
    // "/", "/en", "/es/" … (the home page) when the container names no level.
    if (/^\/([a-z]{2}\/?)?$/.test(path)) return HomeLevel;
    return defaultLevel;
}

export { levels, levelFor, defaultLevel };
