/* ============================================================================
   Jokes — script.js
   Beginner-friendly API integration with plain JavaScript (no frameworks).

   Data flow overview:
   fetchJokes() -> parse JSON -> removeDuplicates() -> store in allJokes[]
   -> renderTabs() -> filterJokes(activeTab) -> renderJokes(filteredList)
   ============================================================================ */

// 1. API endpoint (JokeAPI v2 official fast domain — exact same JSON as sv443.net/jokeapi/v2)
const API_URL =
  "https://v2.jokeapi.dev/joke/Miscellaneous?type=twopart&amount=10";

// Number of sequential API requests to make when the app starts
const INITIAL_BATCHES = 5;
// Number of sequential API requests when the user clicks "Load more jokes"
const LOAD_MORE_BATCHES = 3;

// 2. Category tabs configuration
// "key" matches either "all", "safe", or a property name inside joke.flags
const TABS = [
  { key: "all", label: "All" },
  { key: "safe", label: "Safe" },
  { key: "nsfw", label: "NSFW" },
  { key: "political", label: "Political" },
  { key: "racist", label: "Racist" },
  { key: "sexist", label: "Sexist" },
  { key: "explicit", label: "Explicit" },
];

// Flag labels matching the fields returned inside joke.flags from the API
const FLAG_LABELS = {
  nsfw: "NSFW",
  religious: "Religious",
  political: "Political",
  racist: "Racist",
  sexist: "Sexist",
  explicit: "Explicit",
};

// 3. App State — kept in one array so switching tabs never re-fetches
let allJokes = [];      // Single array storing every unique joke we have fetched
let activeTab = "safe"; // Default tab is "Safe"
let isLoading = false;  // Prevents overlapping fetches if a button is clicked twice

// 4. Grab references to HTML elements we will update
const tabsContainer = document.getElementById("tabs-container");
const jokesGrid = document.getElementById("jokes-grid");
const loadingState = document.getElementById("loading-state");
const loadingText = document.getElementById("loading-text");
const errorState = document.getElementById("error-state");
const errorMessage = document.getElementById("error-message");
const emptyState = document.getElementById("empty-state");

const retryBtn = document.getElementById("retry-btn");
const loadMoreHeaderBtn = document.getElementById("load-more-header-btn");
const loadMoreEmptyBtn = document.getElementById("load-more-empty-btn");

/* ============================================================================
   CORE FUNCTIONS
   ============================================================================ */

/**
 * Fetches jokes from JokeAPI using fetch() and async/await.
 * Because the API returns at most 10 jokes per call, we run `batches` requests
 * one after the other (using `await` inside a for-loop) and merge them into
 * our single `allJokes` array without duplicates.
 */
async function fetchJokes(batches = INITIAL_BATCHES) {
  if (isLoading) return;
  isLoading = true;

  setLoadingUI(true, `Loading... (request 1 of ${batches})`);
  hideErrorUI();

  const newlyFetched = [];

  try {
    // Make requests ONE AFTER THE OTHER (not all at once)
    for (let i = 1; i <= batches; i++) {
      loadingText.textContent = `Loading... (request ${i} of ${batches})`;

      // Cancel the request if the server takes longer than 15 seconds
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      let response;
      try {
        response = await fetch(API_URL, { signal: controller.signal });
      } finally {
        clearTimeout(timeoutId);
      }

      // Check for HTTP errors like 404 or 500
      if (!response.ok) {
        throw new Error(`Server responded with status ${response.status}`);
      }

      // Parse the JSON response body into a JavaScript object
      const data = await response.json();

      // JokeAPI includes an "error" boolean in its JSON response
      if (data.error) {
        throw new Error(data.message || "The JokeAPI returned an error.");
      }

      // Add the jokes from this batch to our temporary array
      if (Array.isArray(data.jokes)) {
        newlyFetched.push(...data.jokes);
      }
    }

    // Combine existing jokes with the new batch and remove any duplicate IDs
    allJokes = removeDuplicates([...allJokes, ...newlyFetched]);

    // Done loading — hide spinner before rendering so empty-state checks work accurately
    isLoading = false;
    setLoadingUI(false);

    // Refresh tab counts and display jokes for the currently active tab
    renderTabs();
    const visibleJokes = filterJokes(activeTab);
    renderJokes(visibleJokes);
  } catch (error) {
    console.error("Failed to fetch jokes:", error);

    // If earlier batches in the loop succeeded before one failed, keep those jokes!
    if (newlyFetched.length > 0) {
      allJokes = removeDuplicates([...allJokes, ...newlyFetched]);
      isLoading = false;
      setLoadingUI(false);
      renderTabs();
      renderJokes(filterJokes(activeTab));
      return;
    }

    const friendlyMessage =
      error.name === "AbortError"
        ? "The request took too long to respond. Please try again."
        : "Could not load jokes from the API. Please check your connection and try again.";
    showErrorUI(friendlyMessage);
  } finally {
    isLoading = false;
    setLoadingUI(false);
  }
}

/**
 * Removes duplicate jokes by checking each joke's unique `id`.
 * Returns a brand-new array containing only the first copy of each ID.
 */
function removeDuplicates(jokesList) {
  const seenIds = new Set();
  const uniqueJokes = [];

  for (const joke of jokesList) {
    if (!seenIds.has(joke.id)) {
      seenIds.add(joke.id);
      uniqueJokes.push(joke);
    }
  }

  return uniqueJokes;
}

/**
 * Filters the already-loaded `allJokes` array based on the selected tab.
 * Notice: NO API call happens here — everything runs instantly in memory!
 */
function filterJokes(tab) {
  if (tab === "all") {
    return allJokes;
  }

  if (tab === "safe") {
    // "Safe" uses the top-level `safe` boolean on each joke
    return allJokes.filter((joke) => joke.safe === true);
  }

  // Every other tab matches a boolean property inside `joke.flags`
  return allJokes.filter((joke) => joke.flags && joke.flags[tab] === true);
}

/**
 * Renders the category navbar tabs with live counts, e.g. "Sexist (3)".
 * Clicking any tab switches immediately and shows the matching jokes.
 */
function renderTabs() {
  tabsContainer.innerHTML = "";

  for (const tab of TABS) {
    const count = filterJokes(tab.key).length;

    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "tab");
    button.className = "tab-btn";
    button.setAttribute("aria-selected", tab.key === activeTab ? "true" : "false");
    button.textContent = `${tab.label} (${count})`;

    if (tab.key === activeTab) {
      button.classList.add("active");
    }

    button.addEventListener("click", () => {
      if (tab.key !== activeTab) {
        switchTab(tab.key);
      }
    });

    tabsContainer.appendChild(button);
  }
}

/**
 * Renders a list of jokes as comic-panel cards inside `#jokes-grid`.
 * If the list is empty, displays the friendly empty-category state instead.
 */
function renderJokes(list) {
  jokesGrid.innerHTML = "";

  if (list.length === 0) {
    if (!isLoading && errorState.classList.contains("hidden")) {
      emptyState.classList.remove("hidden");
    }
    return;
  }

  emptyState.classList.add("hidden");

  for (const joke of list) {
    const card = createJokeCard(joke);
    jokesGrid.appendChild(card);
  }
}

/* ============================================================================
   HELPER FUNCTIONS
   ============================================================================ */

/**
 * Builds a single comic-style joke card DOM element.
 * We only show flag badges for flags explicitly marked `true` in `joke.flags`.
 */
function createJokeCard(joke) {
  const card = document.createElement("article");
  card.className = "joke-card";

  // Top row: Joke ID + any true flag badges from the API
  const header = document.createElement("div");
  header.className = "joke-card-header";

  const idTag = document.createElement("span");
  idTag.className = "joke-id";
  idTag.textContent = `#${joke.id}`;

  const badgesList = document.createElement("div");
  badgesList.className = "badges-list";

  if (joke.flags) {
    for (const [flagKey, flagLabel] of Object.entries(FLAG_LABELS)) {
      if (joke.flags[flagKey] === true) {
        const badge = document.createElement("span");
        badge.className = `badge badge-${flagKey}`;
        badge.textContent = flagLabel;
        badgesList.appendChild(badge);
      }
    }
  }

  header.appendChild(idTag);
  header.appendChild(badgesList);

  // Joke setup (always visible)
  const setupEl = document.createElement("p");
  setupEl.className = "joke-setup";
  setupEl.textContent = joke.setup;

  // Joke delivery / punchline (hidden until user clicks "Show answer")
  const deliveryEl = document.createElement("p");
  deliveryEl.className = "joke-delivery hidden";
  deliveryEl.textContent = joke.delivery;

  // Footer with the "Show answer" toggle button
  const footer = document.createElement("div");
  footer.className = "joke-card-footer";

  const revealBtn = document.createElement("button");
  revealBtn.type = "button";
  revealBtn.className = "reveal-btn";
  revealBtn.textContent = "Show answer";
  revealBtn.setAttribute("aria-expanded", "false");

  revealBtn.addEventListener("click", () => {
    const isHidden = deliveryEl.classList.toggle("hidden");
    const isNowVisible = !isHidden;

    revealBtn.textContent = isNowVisible ? "Hide answer" : "Show answer";
    revealBtn.classList.toggle("revealed", isNowVisible);
    revealBtn.setAttribute("aria-expanded", String(isNowVisible));
  });

  footer.appendChild(revealBtn);

  card.appendChild(header);
  card.appendChild(setupEl);
  card.appendChild(deliveryEl);
  card.appendChild(footer);

  return card;
}

/**
 * Activates a tab and re-renders the UI using our already-loaded `allJokes`.
 */
function switchTab(tabKey) {
  activeTab = tabKey;
  if (allJokes.length > 0) {
    hideErrorUI();
  }
  renderTabs();
  const filtered = filterJokes(activeTab);
  renderJokes(filtered);
}

/**
 * Toggles the loading spinner and disables load buttons while fetching.
 */
function setLoadingUI(loading, message = "Loading...") {
  if (loading) {
    loadingText.textContent = message;
    loadingState.classList.remove("hidden");
    emptyState.classList.add("hidden");
  } else {
    loadingState.classList.add("hidden");
  }

  loadMoreHeaderBtn.disabled = loading;
  loadMoreEmptyBtn.disabled = loading;
  retryBtn.disabled = loading;
}

/**
 * Shows the friendly error box with a "Try again" button.
 */
function showErrorUI(message) {
  errorMessage.textContent = message;
  errorState.classList.remove("hidden");
  emptyState.classList.add("hidden");
}

/**
 * Hides the error box.
 */
function hideErrorUI() {
  errorState.classList.add("hidden");
}

/* ============================================================================
   EVENT LISTENERS & APP STARTUP
   ============================================================================ */

retryBtn.addEventListener("click", () => {
  const batchesToFetch = allJokes.length === 0 ? INITIAL_BATCHES : LOAD_MORE_BATCHES;
  fetchJokes(batchesToFetch);
});

loadMoreHeaderBtn.addEventListener("click", () => fetchJokes(LOAD_MORE_BATCHES));
loadMoreEmptyBtn.addEventListener("click", () => fetchJokes(LOAD_MORE_BATCHES));

// Start the app: draw the initial tabs (0 counts) and fetch the first batches!
renderTabs();
fetchJokes(INITIAL_BATCHES);
