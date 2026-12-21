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

/**
 * Games on the same engine (resources/js/World/games/, docs/games.md): each
 * one is its own chunk, fetched only on its page, so the site's levels never
 * download a game's code. id → { path, load }; `path` is the page's URL
 * segment (after the locale).
 */
const games = {
    cow: {
        path: "project-cow",
        load: () => import("../games/cow/CowLevel.js").then((module) => module.CowLevel),
    },
};

const defaultLevel = PortfolioLevel;

/**
 * Pick the level for a page: an explicit id (e.g. data-level on the canvas
 * container) wins, otherwise the URL path decides. Site levels only; games
 * need resolveLevel().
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

/** The game for an id or a path ("/es/project-cow"), or null. */
function gameFor({ id = null, pathname = "/" } = {}) {
    if (id && games[id]) return games[id];
    const segment = pathname.toLowerCase().replace(/^\/([a-z]{2})(?=\/|$)/, "").split("/")[1] ?? "";
    return Object.values(games).find((game) => game.path === segment) ?? null;
}

/** Like levelFor(), but also loads a game's chunk. */
async function resolveLevel(options = {}) {
    const game = gameFor(options);
    return game ? game.load() : levelFor(options);
}

export { levels, games, levelFor, gameFor, resolveLevel, defaultLevel };
