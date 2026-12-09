// Portfolio project filter: [data-project-filter] buttons (aria-pressed)
// show only the [data-project-list] rows whose data-skills has that id.
// "" shows all. Does nothing on pages without a filter (app.js imports it
// everywhere, so it must not throw).

export function initProjectFilter(root = document) {
    const group = root.querySelector("[data-project-filter]");
    const list = root.querySelector("[data-project-list]");
    if (!group || !list) return false;

    const buttons = [...group.querySelectorAll("[data-filter]")];
    const rows = [...list.children];
    const status = root.querySelector("[data-project-status]");

    function apply(skill) {
        let shown = 0;
        for (const row of rows) {
            const skills = (row.dataset.skills || "").split(" ").filter(Boolean);
            const visible = !skill || skills.includes(skill);
            const wasHidden = row.hidden;
            row.hidden = !visible;
            if (visible) {
                shown++;
                if (wasHidden) {
                    row.classList.remove("is-echo");
                    void row.offsetWidth; // restart the arrival animation
                    row.classList.add("is-echo");
                }
            }
        }
        for (const button of buttons) {
            button.setAttribute("aria-pressed", button.dataset.filter === skill ? "true" : "false");
        }
        if (status?.dataset.template) {
            status.textContent = status.dataset.template.replace(":shown", shown).replace(":total", rows.length);
        }
        return shown;
    }

    group.addEventListener("click", (event) => {
        const button = event.target.closest("[data-filter]");
        if (button && group.contains(button)) apply(button.dataset.filter);
    });
    list.addEventListener("animationend", (event) => event.target.classList?.remove("is-echo"));

    return { apply };
}

if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => initProjectFilter());
    } else {
        initProjectFilter();
    }
}
