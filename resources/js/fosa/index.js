// La Fosa on every page (imported by app.js; docs/ecosystem.md): counts the
// visit, runs the reading tracker on post pages, remembers projects opened
// from the portfolio, fills the HUD in the menu and runs its sound switch.
// The 3D world (home, blog) reads and writes the same progress
// (resources/js/fosa/progress.js).
//
// Never throws: app.js must still reach Alpine.start() if any of this fails.

import { getProgress } from "./progress.js";
import { initReadingTracker } from "./reading.js";
import { initHud } from "./hud.js";
import { initSound } from "./soundSwitch.js";

function attempt(task) {
    try {
        return task();
    } catch (error) {
        console.warn("[fosa]", error);
        return null;
    }
}

/** Projects opened from the portfolio: links with `data-fosa-project="<slug>"` (click or middle click). */
export function trackProjects(doc, progress) {
    const opened = (event) => {
        if (event.type === "auxclick" && event.button !== 1) return;
        const link = event.target?.closest?.("[data-fosa-project]");
        if (link?.dataset.fosaProject) progress.markProject(link.dataset.fosaProject);
    };
    doc.addEventListener("click", opened);
    doc.addEventListener("auxclick", opened);
}

/**
 * @param {object} [options]
 * @param {Document} [options.doc]
 * @param {ReturnType<import('./progress.js').createProgress>} [options.progress]
 */
export function initFosa({ doc = document, progress = getProgress() } = {}) {
    const visit = attempt(() => progress.visit()) ?? { first: false };
    attempt(() => initReadingTracker({ root: doc, win: doc.defaultView, progress }));
    attempt(() => trackProjects(doc, progress));
    attempt(() => initHud({ doc, progress, first: visit.first }));
    attempt(() => initSound({ doc, progress }));
    return progress;
}

if (typeof document !== "undefined") attempt(() => initFosa());
