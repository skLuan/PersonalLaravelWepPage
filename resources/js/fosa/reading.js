// "Post read" for La Fosa (docs/ecosystem.md → Reading a post, plan E9).
//
// A post counts as read when the visitor reaches its end AND has spent a
// minimum time on it while the tab was visible: words / 450 wpm (fast readers
// aren't punished; adults average ~240 wpm silently), never under a small
// floor. Posts are counted by translation group, so reading the same post in
// the other language doesn't count twice.
//
// Post pages have no 3D canvas, so this runs from app.js on every page and does
// nothing without an `[data-fosa-post]` element. The post view sets:
//   data-fosa-post="<translation group>"  data-words="<n>"
// with a `[data-fosa-end]` sentinel at the end of the body and an optional
// `[data-fosa-read-note]` (hidden; shown with its `data-text`, `:max` replaced
// by the new school size, once the post is counted).

import { getProgress, maxSquids } from "./progress.js";

export const READING = { wpm: 450, floorSeconds: 15 };

/** Seconds of visible time a post of `words` words needs. */
export function readingSeconds(words, { wpm = READING.wpm, floorSeconds = READING.floorSeconds } = {}) {
    const n = Number.isFinite(words) && words > 0 ? words : 0;
    return Math.max(floorSeconds, (n / wpm) * 60);
}

/**
 * @param {object} [options]
 * @param {Document} [options.root]
 * @param {Window} [options.win]
 * @param {ReturnType<import('./progress.js').createProgress>} [options.progress]
 * @param {() => number} [options.clock] milliseconds (performance.now)
 * @returns {null | { readonly counted: boolean, readonly endReached: boolean, visibleSeconds: () => number, stop: () => void }}
 */
export function initReadingTracker({ root = document, win = window, progress = null, clock = () => win.performance.now() } = {}) {
    const article = root.querySelector("[data-fosa-post]");
    if (!article) return null;
    const group = article.dataset.fosaPost;
    if (!group) return null;
    const store = progress ?? getProgress();
    const needed = readingSeconds(Number.parseInt(article.dataset.words ?? "0", 10)) * 1000;
    const sentinel = article.querySelector("[data-fosa-end]") ?? article;
    const controller = new AbortController();
    const { signal } = controller;

    let counted = store.state.read.includes(group);
    let endReached = false;
    let visibleMs = 0;
    let visibleSince = root.visibilityState === "hidden" ? null : clock();
    let timer = null;
    let observer = null;

    const visibleNow = () => visibleMs + (visibleSince === null ? 0 : clock() - visibleSince);

    const stop = () => {
        controller.abort();
        observer?.disconnect();
        if (timer !== null) win.clearTimeout(timer);
        timer = null;
    };

    const showNote = () => {
        const note = article.querySelector("[data-fosa-read-note]");
        if (!note) return;
        // Shown first, filled a moment later: a live region only speaks about changes it was there for.
        note.hidden = false;
        win.setTimeout(() => {
            note.textContent = (note.dataset.text ?? "").replace(":max", String(maxSquids(store.state)));
        }, 100);
    };

    const check = () => {
        if (counted || !endReached || visibleNow() < needed) return;
        counted = true;
        if (store.markRead(group)) showNote();
        stop();
    };

    /** While visible, wake up exactly when the time is up (if the end was already reached). */
    const schedule = () => {
        if (timer !== null) win.clearTimeout(timer);
        timer = null;
        if (counted || visibleSince === null) return;
        const left = needed - visibleNow();
        if (left > 0) timer = win.setTimeout(check, left + 50);
        else check();
    };

    if (counted) return { counted, endReached, visibleSeconds: () => 0, stop };

    root.addEventListener(
        "visibilitychange",
        () => {
            if (root.visibilityState === "hidden") {
                if (visibleSince !== null) visibleMs += clock() - visibleSince;
                visibleSince = null;
            } else if (visibleSince === null) {
                visibleSince = clock();
            }
            schedule();
        },
        { signal }
    );

    const reached = () => {
        if (endReached) return;
        endReached = true;
        check();
        schedule();
    };

    if ("IntersectionObserver" in win) {
        observer = new win.IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) reached();
        });
        observer.observe(sentinel);
    } else {
        const onScroll = () => {
            if (sentinel.getBoundingClientRect().top <= win.innerHeight) reached();
        };
        win.addEventListener("scroll", onScroll, { passive: true, signal });
        onScroll(); // a short post may already end on screen
    }
    schedule();

    return {
        get counted() {
            return counted;
        },
        get endReached() {
            return endReached;
        },
        visibleSeconds: () => visibleNow() / 1000,
        stop,
    };
}
