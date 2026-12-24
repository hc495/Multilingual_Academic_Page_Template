(function () {
  "use strict";

  const AWARDED_VALUE = "__awarded__";
  const PREPRINT_VALUE = "__preprint__";
  const selected = {
    year: new Set(),
    venue: new Set(),
    tag: new Set(),
    firstAuthor: new Set()
  };

  function isTrue(value, fallback) {
    if (value === "true") return true;
    if (value === "false") return false;
    return fallback;
  }

  function getPanels() {
    return Array.from(document.querySelectorAll("[data-publication-filters]"));
  }

  function getListForPanel(panel) {
    return Array.from(document.querySelectorAll("[data-publication-list]")).find(
      list => list.dataset.lang === panel.dataset.lang
    );
  }

  function getItemTags(item) {
    try {
      const tags = JSON.parse(item.dataset.tags || "[]");
      const values = Array.isArray(tags) ? tags : [tags];
      return values
        .filter(tag => typeof tag === "string")
        .map(tag => tag.trim())
        .filter(Boolean);
    } catch (error) {
      return [];
    }
  }

  function collectOptions(panel, type) {
    const list = getListForPanel(panel);
    if (!list) return [];

    if (type === "year") {
      const years = new Map();
      list.querySelectorAll(".publication-item[data-year]").forEach(item => {
        const value = item.dataset.year;
        if (value) years.set(value, (years.get(value) || 0) + 1);
      });
      return Array.from(years, ([value, count]) => ({ value, label: value, count }))
        .sort((a, b) => Number(b.value) - Number(a.value));
    }

    if (type === "firstAuthor") {
      return [{
        value: "true",
        label: panel.dataset.firstAuthorLabel || "First-author",
        count: list.querySelectorAll('.publication-item[data-first-author="true"]').length
      }];
    }

    if (type === "tag") {
      const tags = new Map();
      const configuredMinimum = Number.parseInt(panel.dataset.tagMinCount, 10);
      const minimumCount = Number.isFinite(configuredMinimum)
        ? Math.max(0, configuredMinimum)
        : 1;
      list.querySelectorAll(".publication-item[data-tags]").forEach(item => {
        new Set(getItemTags(item)).forEach(value => {
          tags.set(value, (tags.get(value) || 0) + 1);
        });
      });
      const locale = panel.dataset.lang === "jp" ? "ja" : panel.dataset.lang;
      return Array.from(tags, ([value, count]) => ({ value, label: value, count }))
        .filter(option => option.count >= minimumCount)
        .sort((a, b) =>
          b.count - a.count || a.label.localeCompare(b.label, locale)
        );
    }

    const includePreprints = isTrue(panel.dataset.preprintAsVenue, true);
    const includeAwarded = isTrue(panel.dataset.showAwardFilter, true);
    const venues = new Map();
    list.querySelectorAll(".publication-item[data-filter-venue]").forEach(item => {
      if (item.dataset.venueFilterable === "false") return;
      const value = item.dataset.filterVenue.trim();
      if (!value) return;
      if (value === PREPRINT_VALUE) {
        if (includePreprints) {
          const current = venues.get(value) || {
            label: panel.dataset.preprintLabel,
            count: 0,
            priority: false
          };
          current.count += 1;
          venues.set(value, current);
        }
        return;
      }
      const current = venues.get(value) || {
        label: item.dataset.venueLabel || value,
        count: 0,
        priority: false
      };
      current.count += 1;
      current.priority = current.priority || item.dataset.venueHighPriority === "true";
      venues.set(value, current);
    });

    if (includeAwarded) {
      const awardedCount = list.querySelectorAll('.publication-item[data-awarded="true"]').length;
      if (awardedCount > 0) {
        venues.set(AWARDED_VALUE, {
          label: panel.dataset.awardLabel || "Awarded Papers",
          count: awardedCount,
          priority: false
        });
      }
    }

    const locale = panel.dataset.lang === "jp" ? "ja" : panel.dataset.lang;
    return Array.from(venues, ([value, details]) => ({
      value,
      label: details.label,
      count: details.count,
      priority: details.priority
    })).sort((a, b) => {
      if (a.value === PREPRINT_VALUE) return 1;
      if (b.value === PREPRINT_VALUE) return -1;
      if (a.priority !== b.priority) return a.priority ? -1 : 1;
      if (a.value === AWARDED_VALUE) return -1;
      if (b.value === AWARDED_VALUE) return 1;
      return a.label.localeCompare(b.label, locale);
    });
  }

  function makeChip(panel, type, value, label, count) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "publication-filter-chip";
    button.dataset.filterType = type;
    button.dataset.filterValue = value;
    button.dataset.filterTotal = String(count);
    button.appendChild(document.createTextNode(label));
    if (isTrue(panel.dataset.showOptionCount, true)) {
      const countElement = document.createElement("span");
      countElement.className = "publication-filter-option-count";
      countElement.textContent = `(${count})`;
      button.appendChild(countElement);
    }
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => updateSelection(panel, type, value));
    return button;
  }

  function setPanelExpanded(panel, expanded) {
    const toggle = panel.querySelector("[data-filter-toggle]");
    const controls = panel.querySelector("[data-filter-controls]");
    if (!toggle || !controls) return;
    controls.hidden = !expanded;
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.textContent = expanded ? toggle.dataset.hideLabel : toggle.dataset.showLabel;
  }

  function buildPanel(panel) {
    const toggle = panel.querySelector("[data-filter-toggle]");
    if (toggle) {
      setPanelExpanded(panel, isTrue(panel.dataset.initiallyOpen, false));
      toggle.hidden = false;
      toggle.addEventListener("click", () => {
        const expanded = toggle.getAttribute("aria-expanded") !== "true";
        // Keep the panel state when switching the page language.
        getPanels().forEach(otherPanel => setPanelExpanded(otherPanel, expanded));
      });
    }

    panel.querySelectorAll("[data-filter-options]").forEach(group => {
      const type = group.dataset.filterOptions;
      const list = getListForPanel(panel);
      const total = list ? list.querySelectorAll(".publication-item").length : 0;
      const options = collectOptions(panel, type);
      group.replaceChildren(
        makeChip(panel, type, "", panel.dataset.allLabel, total),
        ...options.map(option =>
          makeChip(panel, type, option.value, option.label, option.count)
        )
      );
    });

    const clearButton = panel.querySelector("[data-filter-clear]");
    if (clearButton) {
      clearButton.addEventListener("click", () => {
        selected.year.clear();
        selected.venue.clear();
        selected.tag.clear();
        selected.firstAuthor.clear();
        applyFilters();
      });
    }
  }

  function updateSelection(panel, type, value) {
    const values = selected[type];
    if (!values) return;

    if (!value) {
      values.clear();
    } else if (panel.dataset.selectionMode === "single") {
      const wasSelected = values.has(value);
      values.clear();
      if (!wasSelected) values.add(value);
    } else if (values.has(value)) {
      values.delete(value);
    } else {
      values.add(value);
    }

    applyFilters();
  }

  function matchesGroup(item, type) {
    const values = selected[type];
    if (!values.size) return true;
    for (const value of values) {
      if (itemBelongsToOption(item, type, value)) return true;
    }
    return false;
  }

  function itemMatches(item) {
    return Object.keys(selected).every(type => matchesGroup(item, type));
  }

  function itemBelongsToOption(item, type, value) {
    if (!value) return true;
    if (type === "firstAuthor") return item.dataset.firstAuthor === value;
    if (type === "year") return item.dataset.year === value;
    if (type === "tag") return getItemTags(item).includes(value);
    if (type === "venue") {
      if (value === AWARDED_VALUE) return item.dataset.awarded === "true";
      return item.dataset.venueFilterable !== "false" && item.dataset.filterVenue === value;
    }
    return false;
  }

  function updateOptionCounts(panel, items, filtersActive, showFractions) {
    const visibleItems = items.filter(item => !item.hidden);
    panel.querySelectorAll(".publication-filter-chip").forEach(button => {
      const countElement = button.querySelector(".publication-filter-option-count");
      if (!countElement) return;
      const total = button.dataset.filterTotal || "0";
      const current = visibleItems.filter(item =>
        itemBelongsToOption(item, button.dataset.filterType, button.dataset.filterValue)
      ).length;
      countElement.textContent = filtersActive && showFractions
        ? `(${current}/${total})`
        : `(${total})`;
    });
  }

  function updatePublicationCounts(panel, visible, itemTotal, filtersActive, showFractions) {
    document.querySelectorAll("[data-publication-total-count]").forEach(counter => {
      if (counter.dataset.lang !== panel.dataset.lang) return;
      const configuredTotal = Number.parseInt(counter.dataset.total, 10);
      const total = Number.isFinite(configuredTotal) ? configuredTotal : itemTotal;
      const unfilteredExtra = Math.max(0, total - itemTotal);
      const current = visible + unfilteredExtra;
      counter.textContent = filtersActive && showFractions ? `${current}/${total}` : String(total);
    });
  }

  function updateSection(section, filtersActive, settings) {
    const items = Array.from(section.querySelectorAll(".publication-item"));
    const visibleCount = items.filter(item => !item.hidden).length;
    const counter = section.querySelector("[data-publication-section-count]");

    if (counter) {
      const total = counter.dataset.total || String(items.length);
      counter.textContent = filtersActive && settings.showFractionalCounts
        ? `(${visibleCount}/${total})`
        : `(${total})`;
    }

    section.hidden = settings.hideEmptySections && filtersActive && visibleCount === 0;

    if (section.tagName !== "DETAILS") return;
    if (filtersActive) {
      if (!section.hasAttribute("data-filter-original-open")) {
        section.dataset.filterOriginalOpen = section.open ? "true" : "false";
      }
      if (settings.autoOpenSections && visibleCount > 0) section.open = true;
    } else if (section.hasAttribute("data-filter-original-open")) {
      section.open = section.dataset.filterOriginalOpen === "true";
      delete section.dataset.filterOriginalOpen;
    }
  }

  function formatResults(template, visible, total) {
    const value = template || "Showing {visible} of {total} papers";
    return value
      .split("{visible}").join(String(visible))
      .split("{total}").join(String(total));
  }

  function applyToPanel(panel, filtersActive) {
    panel.querySelectorAll(".publication-filter-chip").forEach(button => {
      const type = button.dataset.filterType;
      const value = button.dataset.filterValue;
      const pressed = value ? selected[type].has(value) : selected[type].size === 0;
      button.setAttribute("aria-pressed", String(pressed));
    });

    const clearButton = panel.querySelector("[data-filter-clear]");
    if (clearButton) clearButton.disabled = !filtersActive;

    const list = getListForPanel(panel);
    if (!list) return;

    const items = Array.from(list.querySelectorAll(".publication-item"));
    items.forEach(item => {
      item.hidden = !itemMatches(item);
    });

    const settings = {
      autoOpenSections: isTrue(panel.dataset.autoOpenSections, true),
      hideEmptySections: isTrue(panel.dataset.hideEmptySections, true),
      showFractionalCounts: isTrue(panel.dataset.showFractionalCounts, true)
    };
    const visible = items.filter(item => !item.hidden).length;
    updateOptionCounts(panel, items, filtersActive, settings.showFractionalCounts);
    updatePublicationCounts(
      panel,
      visible,
      items.length,
      filtersActive,
      settings.showFractionalCounts
    );
    list.querySelectorAll("[data-publication-section]").forEach(section => {
      updateSection(section, filtersActive, settings);
    });

    const results = panel.querySelector("[data-filter-results]");
    if (results) {
      results.textContent = formatResults(panel.dataset.resultsTemplate, visible, items.length);
    }
  }

  function applyFilters() {
    const filtersActive = selected.year.size > 0 || selected.venue.size > 0 || selected.tag.size > 0 ||
      selected.firstAuthor.size > 0;
    getPanels().forEach(panel => applyToPanel(panel, filtersActive));
  }

  function revealPaper(hash) {
    if (!hash.startsWith("#paper-")) return;
    let item = document.getElementById(hash.slice(1));
    if (!item || !item.matches(".publication-item")) return;

    // Shared links can come from another language.
    const lang = document.querySelector(".lang-link.active")?.dataset.lang;
    const sourceLang = item.closest("[data-publication-list]").dataset.lang;
    if (lang && lang !== sourceLang) {
      const id = item.id.slice(`paper-${sourceLang}-`.length);
      item = document.getElementById(`paper-${lang}-${id}`);
      if (!item) return;
    }

    if (item.hidden) {
      for (const type of Object.keys(selected)) {
        if (!matchesGroup(item, type)) selected[type].clear();
      }
      applyFilters();
    }
    const section = item.closest("details");
    if (section) section.open = true;
    item.focus({ preventScroll: true });
    item.scrollIntoView({ block: "center" });
    item.animate([{ backgroundColor: "rgba(92, 162, 255, 0.36)" }, {}], 1800);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const panels = getPanels();
    panels.forEach(buildPanel);
    applyFilters();
    revealPaper(location.hash);
    window.addEventListener("hashchange", () => revealPaper(location.hash));
    // Repeating the same citation does not trigger hashchange.
    document.addEventListener("click", event => {
      const link = event.target.closest("a.paper-cite-number");
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (link.hash === location.hash && link.pathname === location.pathname) {
        event.preventDefault();
        revealPaper(link.hash);
      }
    });
  });
})();
