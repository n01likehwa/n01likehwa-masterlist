
(() => {
  "use strict";

  const DATA_URL =
    "https://raw.githubusercontent.com/n01likehwa/Leelee-s-archive/main/data/notion_structure.json";

  const MAIN_SITE =
    "https://n01likehwa.github.io/Leelee-s-archive/pages/go.html";

  const CATEGORY_ORDER = ["GH6", "Ongoing", "Kaddy", "Done"];

  const CATEGORY_LABELS = {
    GH6: "GH6",
    Ongoing: "Misc ongoing",
    Kaddy: "Kaddy batches",
    Done: "Finished"
  };

  const masterlist = document.getElementById("masterlist");
  const searchInput = document.getElementById("searchInput");
  const tabs = [...document.querySelectorAll(".category-tab")];

  let categories = {};
  let activeCategory = "GH6";
  let searchTerm = "";
  let allEntries = [];

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function removeEmojis(value) {
    return String(value ?? "")
      .replace(/\p{Extended_Pictographic}/gu, "")
      .replace(/[\uFE0E\uFE0F\u200D]/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, "");
  }

  // Collect every text value, including deeply nested Notion data.
  function collectAllText(value, output = [], visited = new WeakSet()) {
    if (value === null || value === undefined) {
      return output;
    }

    if (typeof value === "string") {
      output.push(value);
      return output;
    }

    if (typeof value === "number" || typeof value === "boolean") {
      output.push(String(value));
      return output;
    }

    if (typeof value !== "object") {
      return output;
    }

    if (visited.has(value)) {
      return output;
    }

    visited.add(value);

    if (Array.isArray(value)) {
      for (const item of value) {
        collectAllText(item, output, visited);
      }
      return output;
    }

    // Explicitly collect common Notion text fields.
    if (typeof value.plain_text === "string") {
      output.push(value.plain_text);
    }

    if (typeof value.content === "string") {
      output.push(value.content);
    }

    if (typeof value.name === "string") {
      output.push(value.name);
    }

    if (typeof value.title === "string") {
      output.push(value.title);
    }

    if (typeof value.text === "string") {
      output.push(value.text);
    }

    for (const [key, child] of Object.entries(value)) {
      if (
        key === "plain_text" ||
        key === "content" ||
        key === "name" ||
        key === "title" ||
        key === "text"
      ) {
        continue;
      }

      collectAllText(child, output, visited);
    }

    return output;
  }

  function propertyText(property) {
    if (!property) return "";

    const type = property.type;
    const value = property[type];

    if (type === "title" || type === "rich_text") {
      return (value || [])
        .map(item => item.plain_text || item.text?.content || "")
        .join("");
    }

    if (type === "select" || type === "status") {
      return value?.name || "";
    }

    if (type === "number") {
      return value == null ? "" : String(value);
    }

    if (type === "checkbox") {
      return value ? "Yes" : "No";
    }

    if (type === "date") {
      return value?.start || "";
    }

    if (
      type === "url" ||
      type === "email" ||
      type === "phone_number"
    ) {
      return value || "";
    }

    return "";
  }

  function getTitle(entry) {
    const title = entry.title || entry.properties?.GO
      ? (
          entry.title ||
          propertyText(entry.properties?.GO) ||
          "Untitled GO"
        )
      : "Untitled GO";

    return String(title).trim() || "Untitled GO";
  }

  function getNote(entry) {
    return propertyText(entry.properties?.Note).trim();
  }

  function getStatus(entry) {
    return propertyText(entry.properties?.Status).trim();
  }

  // Each GO gets its own complete searchable text index.
  function makeSearchable(entry) {
    const collected = collectAllText(entry);
    return normalize(collected.join(" "));
  }

  function sortAlphabetically(entries) {
    return [...entries].sort((a, b) =>
      getTitle(a).localeCompare(getTitle(b), undefined, {
        sensitivity: "base",
        numeric: true
      })
    );
  }

  // Find all four masterlist databases.
  function buildCategories(data) {
    const blocks = data.blocks || [];

    for (const block of blocks) {
      if (
        block.type === "child_database" &&
        block.database &&
        CATEGORY_ORDER.includes(block.database.title)
      ) {
        categories[block.database.title] = block.database;
      }
    }
  }

  // Build an index from every GO, including all nested content.
  function buildIndex() {
    allEntries = [];

    for (const category of CATEGORY_ORDER) {
      const entries = categories[category]?.entries || [];

      for (const entry of entries) {
        allEntries.push({
          ...entry,
          _category: category,
          _search: makeSearchable(entry)
        });
      }
    }
  }

  function createSummary() {
    let summary = document.getElementById("masterlist-summary");

    if (!summary) {
      summary = document.createElement("p");
      summary.id = "masterlist-summary";
      summary.className = "masterlist-summary";
      masterlist.before(summary);
    }

    return summary;
  }

  function updateTabs() {
    tabs.forEach(tab => {
      const selected =
        !searchTerm && tab.dataset.category === activeCategory;

      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-pressed", String(selected));
    });
  }

  function renderCards() {
    const summary = createSummary();

    let filteredEntries;

    if (searchTerm) {
      const searchWords = searchTerm
        .split(/\s+/)
        .map(normalize)
        .filter(Boolean);

      filteredEntries = allEntries.filter(entry =>
        searchWords.every(word => entry._search.includes(word))
      );
    } else {
      filteredEntries = allEntries.filter(
        entry => entry._category === activeCategory
      );
    }

    const visibleEntries = sortAlphabetically(filteredEntries);

    summary.textContent = searchTerm
      ? `${visibleEntries.length} result${visibleEntries.length === 1 ? "" : "s"} across all categories`
      : `${visibleEntries.length} group order${visibleEntries.length === 1 ? "" : "s"}`;

    if (!visibleEntries.length) {
      masterlist.innerHTML =
        '<p class="masterlist-empty">No group orders found.</p>';
      return;
    }

    masterlist.innerHTML = `
      <div class="go-card-list">
        ${visibleEntries.map(entry => {
          const title = removeEmojis(getTitle(entry));
          const note = removeEmojis(getNote(entry));
          const status = removeEmojis(getStatus(entry));
          const category =
            CATEGORY_LABELS[entry._category] || entry._category;

          const openUrl =
            `${MAIN_SITE}?id=${encodeURIComponent(entry.id)}`;

          return `
            <article class="go-card">
              <div class="go-card-main">
                <h2 class="go-card-title">
                  ${escapeHtml(title)}
                </h2>

                <div class="go-card-meta">
                  <span class="go-card-category">
                    ${escapeHtml(category)}
                  </span>

                  ${status
                    ? `<span>${escapeHtml(status)}</span>`
                    : ""}
                </div>

                ${note
                  ? `<p class="go-card-note">${escapeHtml(note)}</p>`
                  : ""}
              </div>

              <a
                class="go-open-button"
                href="${escapeHtml(openUrl)}"
              >Open</a>
            </article>
          `;
        }).join("")}
      </div>
    `;
  }

  function setCategory(category) {
    activeCategory = category;
    searchInput.value = "";
    searchTerm = "";

    updateTabs();
    renderCards();
  }

  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      setCategory(tab.dataset.category);
    });
  });

  searchInput.addEventListener("input", () => {
    searchTerm = searchInput.value.trim();

    updateTabs();
    renderCards();
  });

  masterlist.innerHTML =
    '<p class="masterlist-loading">Loading masterlist...</p>';

  fetch(DATA_URL + "?v=" + Date.now())
    .then(response => {
      if (!response.ok) {
        throw new Error("Could not load Notion data.");
      }

      return response.json();
    })
    .then(data => {
      buildCategories(data);
      buildIndex();
      updateTabs();
      renderCards();
    })
    .catch(error => {
      console.error("Masterlist loading error:", error);

      masterlist.innerHTML = `
        <p class="masterlist-empty">
          The masterlist could not be loaded.
          Please try again later.
        </p>
      `;

      createSummary().textContent = "";
    });

})();
