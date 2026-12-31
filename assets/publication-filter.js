(function () {
  "use strict";

  const AWARDED_VALUE = "__awarded__";
  const PREPRINT_VALUE = "__preprint__";
  const mobile = window.matchMedia("(max-width: 800px)");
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
    return panel.closest("[data-publication-list]");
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
    button.dataset.filterLabel = label;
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
    toggle.setAttribute("aria-label", expanded ? toggle.dataset.hideLabel : toggle.dataset.showLabel);
    panel.querySelector("[data-filter-summary]").textContent = expanded
      ? toggle.dataset.hideLabel
      : toggle.dataset.selection || toggle.dataset.showLabel;
  }

  function positionFilters(keepVisible = false) {
    const panel = document.querySelector("[data-publication-filters].active");
    if (!panel) return;
    const list = getListForPanel(panel);
    const heading = list?.previousElementSibling;
    if (!heading || !list) return;

    // The mobile toolbar stays in the list's flow and sticks below the navbar.
    if (mobile.matches) {
      panel.hidden = false;
      if (keepVisible) list.scrollIntoView({ block: "start", behavior: "instant" });
      return;
    }

    // The fixed navigation covers the first part of the viewport.
    const nav = document.querySelector(".top-lang-bar");
    const top = Math.max(0, nav?.getBoundingClientRect().bottom || 0);
    const bottom = window.innerHeight;
    const rule = heading.getBoundingClientRect();
    const title = heading.querySelector("h2") || heading;
    const end = list.getBoundingClientRect().bottom;
    const entering = top < title.getBoundingClientRect().top && rule.bottom < bottom && bottom <= end;
    const pinned = rule.bottom <= top && top < end;

    if (!entering && !pinned && keepVisible) {
      // A selection can shorten the list enough to move both edges outside it.
      // Return to the start of the results so the user can refine or clear it.
      window.scrollBy({ top: Math.ceil(rule.bottom - top), behavior: "instant" });
      positionFilters();
      return;
    }
    panel.hidden = !entering && !pinned;
    if (panel.hidden) return;

    // Keep both positions aligned with the Publications rule inside the writing area.
    const right = Math.max(12, document.documentElement.clientWidth - rule.right);
    panel.style.setProperty("--filters-right", `${right}px`);
    panel.style.setProperty("--filters-width", `${rule.width}px`);
    panel.style.setProperty("--filters-top", `${(pinned ? top : rule.bottom) + 8}px`);
  }

  function watchFilterPosition(panels) {
    let pending = false;
    function schedule() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        positionFilters();
      });
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // Language switches, folding sections and late-loading images can all move the list.
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    panels.forEach(panel => {
      const list = getListForPanel(panel);
      const heading = list?.previousElementSibling;
      if (heading) observer.observe(heading);
      if (list) observer.observe(list);
    });
    positionFilters();
  }

  function buildPanel(panel) {
    const toggle = panel.querySelector("[data-filter-toggle]");
    if (toggle) {
      setPanelExpanded(panel, !mobile.matches && isTrue(panel.dataset.initiallyOpen, false));
      toggle.hidden = false;
      toggle.addEventListener("click", () => {
        const expanded = toggle.getAttribute("aria-expanded") !== "true";
        // Keep the panel state when switching the page language.
        getPanels().forEach(otherPanel => setPanelExpanded(otherPanel, expanded));
        if (expanded && mobile.matches && panel.getBoundingClientRect().top > window.innerHeight / 4) {
          panel.scrollIntoView({ block: "start", behavior: "instant" });
        }
      });
      panel.addEventListener("keydown", event => {
        if (event.key !== "Escape" || toggle.getAttribute("aria-expanded") !== "true") return;
        toggle.click();
        toggle.focus({ preventScroll: true });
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
        applyFilters(true);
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

    applyFilters(true);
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
    const labels = [];
    panel.querySelectorAll(".publication-filter-chip").forEach(button => {
      const type = button.dataset.filterType;
      const value = button.dataset.filterValue;
      const pressed = value ? selected[type].has(value) : selected[type].size === 0;
      button.setAttribute("aria-pressed", String(pressed));
      if (value && pressed) labels.push(button.dataset.filterLabel);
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
    const toggle = panel.querySelector("[data-filter-toggle]");
    toggle.dataset.selection = labels.join(" · ");
    if (toggle.getAttribute("aria-expanded") === "false") {
      panel.querySelector("[data-filter-summary]").textContent = toggle.dataset.selection || toggle.dataset.showLabel;
    }
    const count = panel.querySelector("[data-filter-count]");
    if (count) count.textContent = filtersActive ? `${visible} / ${items.length}` : String(items.length);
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

  function applyFilters(keepVisible = false) {
    const filtersActive = selected.year.size > 0 || selected.venue.size > 0 || selected.tag.size > 0 ||
      selected.firstAuthor.size > 0;
    getPanels().forEach(panel => applyToPanel(panel, filtersActive));
    if (keepVisible) positionFilters(true);
  }

  function isPlainClick(event) {
    return !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
  }

  function positionPreview(preview, link) {
    const anchor = link.getBoundingClientRect();
    const row = preview.parentElement.getBoundingClientRect();
    const bounds = link.closest(".markdown-body").getBoundingClientRect();
    const nav = document.querySelector(".top-lang-bar");
    const top = Math.max(0, nav?.getBoundingClientRect().bottom || 0);
    const left = Math.max(10, bounds.left);
    const right = Math.min(document.documentElement.clientWidth - 10, bounds.right);
    const center = anchor.left + anchor.width / 2;
    preview.style.maxWidth = `${right - left}px`;
    const width = preview.offsetWidth;
    preview.style.left = `${Math.max(left, Math.min(center - width / 2, right - width)) - row.left}px`;

    // Choose a side using viewport space, then anchor to the row so scrolling is native.
    const above = Math.min(anchor.top, window.innerHeight) - top;
    const below = window.innerHeight - Math.max(anchor.bottom, top);
    const upwards = above > below;
    preview.style.top = upwards ? "auto" : `${anchor.bottom - row.top + 8}px`;
    preview.style.bottom = upwards ? `${row.bottom - anchor.top + 8}px` : "auto";
    preview.style.maxHeight = `${Math.max(above, below) - 20}px`;
  }

  function openPaperPreview(link, item, keyboard) {
    const lang = item.closest("[data-publication-list]").dataset.lang;
    const preview = document.createElement("div");
    preview.className = `paper-preview publication-list wide_list lang-${lang}`;
    preview.setAttribute("role", "dialog");
    preview.setAttribute("aria-label", link.getAttribute("aria-label"));
    preview.tabIndex = -1;

    // Reuse the actual numbered entry, including its links and local collapse controls.
    const list = item.parentElement.cloneNode(false);
    const copy = item.cloneNode(true);
    copy.removeAttribute("id");
    copy.removeAttribute("tabindex");
    copy.hidden = false;
    list.append(copy);
    preview.append(list);
    link.closest("li").append(preview);
    link.setAttribute("aria-expanded", "true");
    positionPreview(preview, link);
    if (keyboard) preview.focus({ preventScroll: true });

    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    function close() {
      clearTimeout(timer);
      controller.abort();
      preview.remove();
      link.setAttribute("aria-expanded", "false");
    }
    for (const element of [link, preview]) {
      element.addEventListener("pointerenter", () => clearTimeout(timer), { signal });
      element.addEventListener("pointerleave", event => {
        if (event.pointerType !== "mouse") return;
        clearTimeout(timer);
        timer = setTimeout(close, 3000);
      }, { signal });
    }
    document.addEventListener("click", event => {
      if (preview.contains(event.target)) return;
      if (link.contains(event.target) && isPlainClick(event)) event.preventDefault();
      close();
    }, { capture: true, signal });
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      close();
      link.focus({ preventScroll: true });
    }, { signal });
    window.addEventListener("resize", () => positionPreview(preview, link), { signal });
    window.addEventListener("hashchange", close, { signal });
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
    if (panels.length) {
      watchFilterPosition(panels);
      mobile.addEventListener("change", () => {
        panels.forEach(panel => setPanelExpanded(panel, !mobile.matches && isTrue(panel.dataset.initiallyOpen, false)));
        positionFilters();
      });
    }
    window.addEventListener("hashchange", () => revealPaper(location.hash));
    document.querySelectorAll(".research-programme .paper-cite-number").forEach(link => {
      link.setAttribute("aria-haspopup", "dialog");
      link.setAttribute("aria-expanded", "false");
      link.title = "";
    });
    document.addEventListener("click", event => {
      const link = event.target.closest("a.paper-cite-number");
      if (!link || !isPlainClick(event)) return;
      if (link.pathname !== location.pathname) return;
      const item = document.getElementById(link.hash.slice(1));
      if (link.closest(".research-programme") && item?.matches(".publication-item")) {
        event.preventDefault();
        openPaperPreview(link, item, event.detail === 0);
      } else if (link.hash === location.hash) {
        // Repeating the same citation does not trigger hashchange.
        event.preventDefault();
        revealPaper(link.hash);
      }
    });
  });
})();
