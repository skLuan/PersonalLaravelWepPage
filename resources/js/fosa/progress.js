// La Fosa's memory on this device (docs/ecosystem.md → Persistence).
//
// One localStorage key ("fosa"), versioned, holding ids and counters only:
// posts read (their translation group, so translations count once), projects
// opened, the generation, the school's size, nest points, when the visitor
// was last here (for absence → predators) and whether they turned the sound
// on. No cookies, nothing sent anywhere.
//
// Used on every page (app.js: reading tracker, HUD) and by the 3D world
// (EcosystemDriver), possibly as two module instances, so nothing is cached
// beyond the last raw string read: every read goes back to storage, every
// write fires a "fosa:progress" event on the document, and other tabs are
// picked up through the "storage" event.
//
// Never throws: with storage blocked (private mode, disabled cookies) it keeps
// the state in memory for the page, so the site and the world still work.

export const FOSA_KEY = "fosa";
export const FOSA_VERSION = 1;
export const CHANGE_EVENT = "fosa:progress";
/** Fired (after CHANGE_EVENT) when the visitor starts over: the world restarts its school. */
export const RESET_EVENT = "fosa:reset";
/**
 * The world's live numbers for the HUD, on the document twice a second while a
 * school swims (World/systems/EcosystemDriver.js): `detail` is
 * `{ alive, maxAlive, hunger, generation, ending, saved }`, or null when it
 * stops. `saved` is false for a school that isn't the visitor's (the lab,
 * the demo): the sound plays it, the HUD keeps showing the saved one.
 */
export const STATS_EVENT = "fosa:stats";
/**
 * What happens to the school, as it happens (EcosystemDriver: home, blog,
 * lab, demo): `detail.type` is "starved", "caught", "born", "cycleEnd" or
 * "hatch". The sound (fosa/soundSwitch.js) plays them.
 */
export const SIM_EVENT = "fosa:sim";
/**
 * Music the page listens to (the lab's music mode, resources/js/music/):
 * `detail` is `{ type: "tempo", bpm }`, `{ type: "beat" }` or
 * `{ type: "key", midi }`. The sound follows it.
 */
export const MUSIC_EVENT = "fosa:music";

/** Squids at the start of a cycle; each post read makes room for one more, up to `max`. */
export const SCHOOL = { start: 5, max: 10 };

/** Away longer than this, and the next page load is a new visit. */
export const VISIT_GAP_MS = 30 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Most ids kept per list (a tampered or ancient list can't grow without end). */
const LIST_LIMIT = 500;

function blank(now) {
    return {
        v: FOSA_VERSION,
        since: now,
        seen: now,
        visits: 1,
        away: 0,
        generation: 1,
        school: null,
        points: 0,
        read: [],
        projects: [],
        subscribed: false,
        sound: false,
    };
}

const count = (value, fallback = 0, max = Number.MAX_SAFE_INTEGER) =>
    Number.isFinite(value) && value >= 0 ? Math.min(Math.floor(value), max) : fallback;

const idList = (value) =>
    Array.isArray(value)
        ? [...new Set(value.filter((id) => typeof id === "string" && id.length > 0 && id.length <= 120))].slice(-LIST_LIMIT)
        : [];

/** Any stored value → a valid state (wrong types and versions are repaired, not trusted). */
export function sanitize(raw, now = Date.now()) {
    const base = blank(now);
    if (!raw || typeof raw !== "object" || raw.v !== FOSA_VERSION) return base;
    return {
        v: FOSA_VERSION,
        since: count(raw.since, now),
        seen: count(raw.seen, now),
        visits: Math.max(1, count(raw.visits, 1)),
        away: count(raw.away, 0),
        generation: Math.max(1, count(raw.generation, 1)),
        school: raw.school === null || raw.school === undefined ? null : count(raw.school, null, SCHOOL.max),
        points: count(raw.points, 0),
        read: idList(raw.read),
        projects: idList(raw.projects),
        subscribed: raw.subscribed === true,
        sound: raw.sound === true,
    };
}

/** How many squids may live at once: 5, plus one per post read, up to 10. */
export function maxSquids(state) {
    return Math.min(SCHOOL.max, SCHOOL.start + (state?.read?.length ?? 0));
}

/** Whole days the visitor was away before this visit. */
export function daysAway(state) {
    return Math.floor((state?.away ?? 0) / DAY_MS);
}

/** The in-memory stand-in when localStorage is blocked; shared by every module instance on the page. */
function memoryStorage() {
    const holder = globalThis;
    holder.__fosaMemory ??= new Map();
    const map = holder.__fosaMemory;
    return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => void map.set(key, String(value)),
        removeItem: (key) => void map.delete(key),
    };
}

/** window.localStorage if it can be used, else memory. */
function pageStorage() {
    try {
        const storage = globalThis.localStorage;
        const probe = "__fosa_probe__";
        storage.setItem(probe, "1");
        storage.removeItem(probe);
        return storage;
    } catch {
        return memoryStorage();
    }
}

/**
 * @param {object} [options]
 * @param {Storage} [options.storage] defaults to localStorage (or memory when blocked)
 * @param {EventTarget} [options.events] where change events fire (the document)
 * @param {() => number} [options.now]
 */
export function createProgress({ storage = pageStorage(), events = globalThis.document, now = () => Date.now() } = {}) {
    let lastRaw;
    let lastState;

    const read = () => {
        let raw = null;
        try {
            raw = storage.getItem(FOSA_KEY);
        } catch {
            storage = memoryStorage(); // blocked: memory from now on (shared on the page)
            raw = storage.getItem(FOSA_KEY);
        }
        if (raw !== null && raw === lastRaw && lastState) return lastState;
        let parsed = null;
        try {
            parsed = raw ? JSON.parse(raw) : null;
        } catch {
            parsed = null;
        }
        lastRaw = raw;
        lastState = freeze(sanitize(parsed, now()));
        return lastState;
    };

    const emit = (state) => events?.dispatchEvent?.(new CustomEvent(CHANGE_EVENT, { detail: state }));

    const write = (state) => {
        const clean = sanitize(state, now());
        const raw = JSON.stringify(clean);
        try {
            storage.setItem(FOSA_KEY, raw);
        } catch {
            // Full or blocked mid-visit: fall back to memory for the rest of the page.
            storage = memoryStorage();
            storage.setItem(FOSA_KEY, raw);
        }
        lastRaw = raw;
        lastState = freeze(clean);
        stored = true;
        emit(lastState);
        return lastState;
    };

    /** Read, change a copy, write back (and tell everyone). */
    const update = (change) => {
        const draft = structuredClone(read());
        draft.read = [...draft.read];
        draft.projects = [...draft.projects];
        change(draft);
        return write(draft);
    };

    let stored = false; // anything saved on this device yet (see `known`)
    try {
        stored = storage.getItem(FOSA_KEY) !== null;
    } catch {
        storage = memoryStorage();
        stored = storage.getItem(FOSA_KEY) !== null;
    }

    return {
        get state() {
            return read();
        },

        /** True once anything was saved on this device (the first page of the first visit is false). */
        get known() {
            return stored;
        },

        /**
         * Call once per page load: a new visit after VISIT_GAP_MS away
         * (counts the visit and remembers how long the visitor was gone).
         * @returns {{ newVisit: boolean, first: boolean, away: number }}
         */
        visit() {
            const time = now();
            const first = !stored;
            let newVisit = first;
            update((state) => {
                const gone = time - state.seen;
                if (!first && gone > VISIT_GAP_MS) {
                    newVisit = true;
                    state.visits += 1;
                    state.away = gone;
                }
                state.seen = time;
            });
            return { newVisit, first, away: read().away };
        },

        /** A post was read (by its translation group). @returns {boolean} newly counted */
        markRead(group) {
            if (!group || read().read.includes(group)) return false;
            update((state) => state.read.push(String(group)));
            return true;
        },

        /** A project was opened. @returns {boolean} newly counted */
        markProject(slug) {
            if (!slug || read().projects.includes(slug)) return false;
            update((state) => state.projects.push(String(slug)));
            return true;
        },

        setGeneration(generation) {
            if (generation === read().generation) return;
            update((state) => (state.generation = generation));
        },

        /** How many squids are alive (saved as the school leaves the page). */
        setSchool(alive) {
            if (alive === read().school) return;
            update((state) => (state.school = alive));
        },

        /** The visitor turned La Fosa's sound on or off (fosa/soundSwitch.js). */
        setSound(on) {
            if (Boolean(on) === read().sound) return;
            update((state) => (state.sound = Boolean(on)));
        },

        addPoints(points = 1) {
            if (!(points > 0)) return;
            update((state) => (state.points += points));
        },

        /** Forget everything (the HUD's "start over"). */
        reset() {
            try {
                storage.removeItem(FOSA_KEY);
            } catch {
                // blocked: memory is cleared below
            }
            memoryStorage().removeItem(FOSA_KEY);
            stored = false;
            lastRaw = undefined;
            lastState = undefined;
            emit(read());
            events?.dispatchEvent?.(new CustomEvent(RESET_EVENT));
        },

        /**
         * Call `listener(state)` after every change: on this page (any module
         * instance) and in other tabs.
         * @param {(state: object) => void} listener
         * @param {{ signal?: AbortSignal }} [options]
         */
        onChange(listener, { signal } = {}) {
            events?.addEventListener?.(CHANGE_EVENT, (event) => listener(event.detail ?? read()), { signal });
            globalThis.addEventListener?.(
                "storage",
                (event) => {
                    if (event.key === FOSA_KEY || event.key === null) listener(read());
                },
                { signal }
            );
        },

        /**
         * Call `listener()` when the visitor starts over: here (reset()) or in
         * another tab (the key removed or the storage cleared).
         * @param {() => void} listener
         * @param {{ signal?: AbortSignal }} [options]
         */
        onReset(listener, { signal } = {}) {
            events?.addEventListener?.(RESET_EVENT, () => listener(), { signal });
            globalThis.addEventListener?.(
                "storage",
                (event) => {
                    if (event.key === null || (event.key === FOSA_KEY && event.newValue === null)) listener();
                },
                { signal }
            );
        },
    };
}

function freeze(state) {
    Object.freeze(state.read);
    Object.freeze(state.projects);
    return Object.freeze(state);
}

let pageProgress = null;

/** The page's store (one per page; created on first use). */
export function getProgress() {
    pageProgress ??= createProgress();
    return pageProgress;
}
