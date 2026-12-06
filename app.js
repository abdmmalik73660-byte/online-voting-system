/* ==========================================================================
   Online Voting System - Main Application Script
   Handles LocalStorage persistence, navigation, validation, voting & admin.
   ========================================================================== */

(function () {
  "use strict";

  // -------------------- STORAGE KEYS & CONSTANTS --------------------
  const STORAGE_KEYS = {
    CANDIDATES: "ovs_candidates",
    VOTERS: "ovs_voters",
    VOTING_OPEN: "ovs_voting_open",
    CURRENT_VOTER: "ovs_current_voter_id",
    ADMIN_SESSION: "ovs_admin_logged_in"
  };

  // Demo Administrator Credentials (for college practical demonstration)
  const ADMIN_CREDENTIALS = {
    username: "admin",
    password: "admin123"
  };

  // Default sample candidates loaded on first visit or after demo reset
  const DEFAULT_CANDIDATES = [
    {
      id: "CAND-01",
      name: "Aarav Mehta",
      intro: "Advocating for transparent governance, modern lab infrastructure, and student coding clubs.",
      photo: "assets/candidate-1.svg",
      votes: 0
    },
    {
      id: "CAND-02",
      name: "Ananya Verma",
      intro: "Focused on campus sustainability, mental wellness support, and peer mentorship programs.",
      photo: "assets/candidate-2.svg",
      votes: 0
    },
    {
      id: "CAND-03",
      name: "Rohan Kulkarni",
      intro: "Committed to hands-on technical workshops, hackathon grants, and placement readiness.",
      photo: "assets/candidate-3.svg",
      votes: 0
    },
    {
      id: "CAND-04",
      name: "Sneha Iyer",
      intro: "Promoting inclusive cultural activities, digital library access, and open student dialogue.",
      photo: "assets/candidate-4.svg",
      votes: 0
    }
  ];

  // -------------------- APPLICATION STATE --------------------
  let state = {
    currentPage: "home",
    selectedCandidateId: null,
    candidates: [],
    voters: [],
    votingOpen: true,
    currentVoterId: null,
    adminLoggedIn: false
  };

  // Holds callback for reusable confirmation modal
  let pendingModalConfirm = null;
  let toastTimer = null;

  // -------------------- LOCAL STORAGE HELPERS --------------------

  // In-memory fallback if browser blocks localStorage (e.g., strict file:// mode)
  const memoryStorage = {};

  /**
   * Reads and parses JSON safely from localStorage.
   */
  function readStorage(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : fallback;
    } catch (error) {
      return Object.prototype.hasOwnProperty.call(memoryStorage, key)
        ? memoryStorage[key]
        : fallback;
    }
  }

  /**
   * Serializes and writes data safely to localStorage.
   */
  function writeStorage(key, value) {
    memoryStorage[key] = value;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // Fallback already persisted in memoryStorage
    }
  }

  /**
   * Initializes application data in localStorage if not already present.
   */
  function initializeData() {
    const savedCandidates = readStorage(STORAGE_KEYS.CANDIDATES, null);
    if (!Array.isArray(savedCandidates)) {
      state.candidates = DEFAULT_CANDIDATES.map((c) => ({ ...c }));
      writeStorage(STORAGE_KEYS.CANDIDATES, state.candidates);
    } else {
      state.candidates = savedCandidates;
    }

    const savedVoters = readStorage(STORAGE_KEYS.VOTERS, null);
    if (!Array.isArray(savedVoters)) {
      state.voters = [];
      writeStorage(STORAGE_KEYS.VOTERS, state.voters);
    } else {
      state.voters = savedVoters;
    }

    const savedVotingOpen = readStorage(STORAGE_KEYS.VOTING_OPEN, null);
    if (typeof savedVotingOpen !== "boolean") {
      state.votingOpen = true;
      writeStorage(STORAGE_KEYS.VOTING_OPEN, true);
    } else {
      state.votingOpen = savedVotingOpen;
    }

    state.currentVoterId = readStorage(STORAGE_KEYS.CURRENT_VOTER, null);
    state.adminLoggedIn = Boolean(readStorage(STORAGE_KEYS.ADMIN_SESSION, false));
  }

  /**
   * Saves updated candidates array to localStorage.
   */
  function saveCandidates() {
    writeStorage(STORAGE_KEYS.CANDIDATES, state.candidates);
  }

  /**
   * Saves updated voters array to localStorage.
   */
  function saveVoters() {
    writeStorage(STORAGE_KEYS.VOTERS, state.voters);
  }

  /**
   * Returns the currently logged-in voter object, or null if none.
   */
  function getCurrentVoter() {
    if (!state.currentVoterId) return null;
    const targetId = String(state.currentVoterId).toLowerCase();
    return state.voters.find(
      (v) => v && typeof v.voterId === "string" && v.voterId.toLowerCase() === targetId
    ) || null;
  }

  /**
   * Returns total number of votes cast across all candidates.
   */
  function getTotalVotes() {
    return state.candidates.reduce((sum, cand) => sum + (Number(cand.votes) || 0), 0);
  }

  // -------------------- UTILITY HELPERS --------------------

  /**
   * Escapes special HTML characters to prevent XSS in dynamic templates.
   */
  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = String(text ?? "");
    return div.innerHTML;
  }

  /**
   * Displays a temporary toast message at the bottom-right corner.
   */
  function showToast(message, type = "default") {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.className = "toast";
    if (type === "success") toast.classList.add("toast-success");
    if (type === "error") toast.classList.add("toast-error");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.add("hidden");
    }, 3400);
  }

  /**
   * Shows an inline alert message inside a specific alert element.
   */
  function showAlert(elementId, message, type) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.textContent = message;
    el.className = `alert alert-${type}`;
  }

  /**
   * Hides an inline alert element.
   */
  function hideAlert(elementId) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.className = "alert hidden";
    el.textContent = "";
  }

  /**
   * Opens the reusable confirmation modal with custom title, message, and callback.
   */
  function openConfirmModal(title, message, confirmLabel, onConfirm) {
    const modal = document.getElementById("confirm-modal");
    document.getElementById("modal-title").textContent = title;
    document.getElementById("modal-message").textContent = message;
    document.getElementById("modal-confirm-btn").textContent = confirmLabel || "Confirm";
    pendingModalConfirm = onConfirm;
    modal.classList.remove("hidden");
  }

  /**
   * Closes the confirmation modal.
   */
  function closeConfirmModal() {
    const modal = document.getElementById("confirm-modal");
    modal.classList.add("hidden");
    pendingModalConfirm = null;
  }

  // -------------------- NAVIGATION & RENDERING --------------------

  /**
   * Navigates to a page section and refreshes all visible UI components.
   */
  function navigateTo(pageName) {
    const validPages = ["home", "register", "candidates", "vote", "results", "about", "admin"];
    if (!validPages.includes(pageName)) {
      pageName = "home";
    }

    state.currentPage = pageName;

    // Toggle visible section
    document.querySelectorAll(".page-section").forEach((section) => {
      section.classList.toggle("active", section.id === `page-${pageName}`);
    });

    // Update active state on primary navbar links
    document.querySelectorAll(".nav-link").forEach((link) => {
      link.classList.toggle("active", link.dataset.page === pageName);
    });

    // Close mobile menu after navigating
    const nav = document.getElementById("main-nav");
    const menuBtn = document.getElementById("mobile-menu-btn");
    nav.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");

    // Keep URL hash updated without jumping (safe on strict file:// origins)
    if (window.location.hash !== `#${pageName}`) {
      try {
        history.replaceState(null, "", `#${pageName}`);
      } catch (error) {
        window.location.hash = pageName;
      }
    }

    renderAll();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  /**
   * Re-renders all UI sections based on current state.
   */
  function renderAll() {
    renderHeaderAuth();
    renderHome();
    renderCandidates();
    renderVotePage();
    renderResults();
    renderAdminDashboard();
  }

  /**
   * Updates header voter session badge and Login/Logout buttons.
   */
  function renderHeaderAuth() {
    const voter = getCurrentVoter();
    const badge = document.getElementById("voter-session-badge");
    const nameEl = document.getElementById("header-voter-name");
    const authBtn = document.getElementById("header-auth-btn");
    const logoutBtn = document.getElementById("header-logout-btn");

    if (voter) {
      nameEl.textContent = `${voter.name} (${voter.voterId})`;
      badge.classList.remove("hidden");
      authBtn.classList.add("hidden");
      logoutBtn.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
      authBtn.classList.remove("hidden");
      logoutBtn.classList.add("hidden");
    }
  }

  /**
   * Updates Home page status badge and overview counters.
   */
  function renderHome() {
    const statusBadge = document.getElementById("home-voting-status");
    if (state.votingOpen) {
      statusBadge.className = "status-badge status-open";
      statusBadge.innerHTML = '<span class="status-dot"></span> Voting Status: Open';
    } else {
      statusBadge.className = "status-badge status-closed";
      statusBadge.innerHTML = '<span class="status-dot"></span> Voting Status: Closed';
    }

    document.getElementById("home-stat-voters").textContent = state.voters.length;
    document.getElementById("home-stat-candidates").textContent = state.candidates.length;
    document.getElementById("home-stat-votes").textContent = getTotalVotes();
  }

  /**
   * Renders candidate cards in the Candidates section.
   */
  function renderCandidates() {
    const grid = document.getElementById("candidates-grid");
    const countBadge = document.getElementById("candidates-count-badge");
    const total = state.candidates.length;
    countBadge.textContent = `${total} ${total === 1 ? "Candidate" : "Candidates"}`;

    if (total === 0) {
      grid.innerHTML = `
        <div class="card empty-state-card" style="grid-column: 1 / -1;">
          <h2>No Candidates Available</h2>
          <p>No candidates have been added yet. An administrator can add candidates from the Admin Dashboard.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = state.candidates
      .map(
        (cand) => `
        <article class="candidate-card">
          <div class="candidate-top">
            <img
              src="${escapeHtml(cand.photo || "assets/candidate-1.svg")}"
              alt="${escapeHtml(cand.name)}"
              class="candidate-photo"
              onerror="this.onerror=null;this.src='assets/candidate-1.svg'"
            />
            <span class="candidate-id-badge">${escapeHtml(cand.id)}</span>
            <h2 class="candidate-name">${escapeHtml(cand.name)}</h2>
            <p class="candidate-intro">${escapeHtml(cand.intro)}</p>
          </div>
          <button
            type="button"
            class="btn btn-primary btn-full select-candidate-btn"
            data-candidate-id="${escapeHtml(cand.id)}"
          >
            Select Candidate
          </button>
        </article>
      `
      )
      .join("");
  }

  /**
   * Renders the Voting page (checks voting status, voter login, and duplicate vote guard).
   */
  function renderVotePage() {
    const statusBadge = document.getElementById("vote-page-status");
    const closedBanner = document.getElementById("vote-closed-banner");
    const authBanner = document.getElementById("vote-auth-banner");
    const alreadyBanner = document.getElementById("vote-already-banner");
    const ballotContainer = document.getElementById("ballot-container");

    // Update page status badge
    if (state.votingOpen) {
      statusBadge.className = "status-badge status-open";
      statusBadge.innerHTML = '<span class="status-dot"></span> Voting Open';
      closedBanner.classList.add("hidden");
    } else {
      statusBadge.className = "status-badge status-closed";
      statusBadge.innerHTML = '<span class="status-dot"></span> Voting Closed';
      closedBanner.classList.remove("hidden");
    }

    const voter = getCurrentVoter();

    // Hide conditional panels first
    authBanner.classList.add("hidden");
    alreadyBanner.classList.add("hidden");
    ballotContainer.classList.add("hidden");

    // 1. Check if voting session is closed
    if (!state.votingOpen) {
      return;
    }

    // 2. Check if voter is logged in
    if (!voter) {
      authBanner.classList.remove("hidden");
      return;
    }

    // 3. Prevent duplicate voting if voter has already cast a vote
    if (voter.hasVoted) {
      const votedCand = state.candidates.find((c) => c.id === voter.votedCandidateId);
      const msgEl = document.getElementById("already-voted-message");
      if (votedCand) {
        msgEl.textContent = `Voter ${voter.name} (${voter.voterId}) has already voted for ${votedCand.name} (${votedCand.id}). Duplicate voting is blocked.`;
      } else {
        msgEl.textContent = `Voter ${voter.name} (${voter.voterId}) has already cast a vote in this election. Duplicate voting is blocked.`;
      }
      alreadyBanner.classList.remove("hidden");
      return;
    }

    // 4. Show active ballot
    ballotContainer.classList.remove("hidden");
    document.getElementById("ballot-voter-name").textContent = voter.name;
    document.getElementById("ballot-voter-id").textContent = voter.voterId;

    const listEl = document.getElementById("vote-candidates-list");
    if (state.candidates.length === 0) {
      listEl.innerHTML = `
        <div class="card" style="grid-column: 1 / -1;">
          <p class="muted-text">No candidates are available to vote for right now.</p>
        </div>
      `;
      document.getElementById("submit-vote-btn").disabled = true;
      return;
    }

    // Ensure selectedCandidateId still exists
    if (
      state.selectedCandidateId &&
      !state.candidates.some((c) => c.id === state.selectedCandidateId)
    ) {
      state.selectedCandidateId = null;
    }

    listEl.innerHTML = state.candidates
      .map((cand) => {
        const isSelected = state.selectedCandidateId === cand.id;
        return `
          <label class="ballot-option ${isSelected ? "selected" : ""}">
            <input
              type="radio"
              name="ballotCandidate"
              value="${escapeHtml(cand.id)}"
              class="ballot-radio"
              ${isSelected ? "checked" : ""}
            />
            <img
              src="${escapeHtml(cand.photo || "assets/candidate-1.svg")}"
              alt="${escapeHtml(cand.name)}"
              class="ballot-avatar"
              onerror="this.onerror=null;this.src='assets/candidate-1.svg'"
            />
            <div class="ballot-info">
              <span class="candidate-id-badge">${escapeHtml(cand.id)}</span>
              <h3>${escapeHtml(cand.name)}</h3>
              <p>${escapeHtml(cand.intro)}</p>
            </div>
          </label>
        `;
      })
      .join("");

    updateBallotFooter();
  }

  /**
   * Updates selection hint text and Submit Vote button state on Voting page.
   */
  function updateBallotFooter() {
    const hintEl = document.getElementById("ballot-selection-hint");
    const submitBtn = document.getElementById("submit-vote-btn");
    const selected = state.candidates.find((c) => c.id === state.selectedCandidateId);

    if (selected) {
      hintEl.innerHTML = `Selected candidate: <strong>${escapeHtml(selected.name)}</strong> (${escapeHtml(selected.id)})`;
      submitBtn.disabled = false;
    } else {
      hintEl.textContent = "No candidate selected yet. Click on a candidate card to select.";
      submitBtn.disabled = true;
    }
  }

  /**
   * Calculates vote statistics and renders the Results page.
   */
  function renderResults() {
    const totalVotes = getTotalVotes();
    const totalVoters = state.voters.length;
    const turnout = totalVoters > 0 ? ((totalVotes / totalVoters) * 100).toFixed(1) : "0.0";

    document.getElementById("results-total-votes").textContent = totalVotes;
    document.getElementById("results-total-voters").textContent = totalVoters;
    document.getElementById("results-turnout").textContent = `${turnout}%`;

    // Determine leading candidate(s)
    const leaderEl = document.getElementById("results-leader");
    let maxVotes = 0;
    state.candidates.forEach((c) => {
      if (c.votes > maxVotes) maxVotes = c.votes;
    });

    const leaders = maxVotes > 0 ? state.candidates.filter((c) => c.votes === maxVotes) : [];
    if (totalVotes === 0 || leaders.length === 0) {
      leaderEl.textContent = "No votes yet";
    } else if (leaders.length === 1) {
      leaderEl.textContent = `${leaders[0].name} (${leaders[0].votes})`;
    } else {
      leaderEl.textContent = `Tie: ${leaders.map((l) => l.name).join(", ")}`;
    }

    // Sort candidates by vote count descending for clear presentation
    const sorted = [...state.candidates].sort((a, b) => b.votes - a.votes);
    const listEl = document.getElementById("results-list");

    if (sorted.length === 0) {
      listEl.innerHTML = '<p class="muted-text">No candidates available to display results.</p>';
      return;
    }

    listEl.innerHTML = sorted
      .map((cand) => {
        const percent = totalVotes > 0 ? ((cand.votes / totalVotes) * 100).toFixed(1) : "0.0";
        const isLeader = maxVotes > 0 && cand.votes === maxVotes;
        const voteLabel = cand.votes === 1 ? "vote" : "votes";

        return `
          <div class="result-row ${isLeader ? "is-leader" : ""}">
            <div class="result-row-top">
              <div class="result-candidate-meta">
                <img
                  src="${escapeHtml(cand.photo || "assets/candidate-1.svg")}"
                  alt="${escapeHtml(cand.name)}"
                  class="result-avatar"
                  onerror="this.onerror=null;this.src='assets/candidate-1.svg'"
                />
                <div>
                  <div class="result-name">
                    ${escapeHtml(cand.name)}
                    ${isLeader ? '<span class="leader-pill">Leading</span>' : ""}
                  </div>
                  <div class="result-sub">${escapeHtml(cand.id)}</div>
                </div>
              </div>
              <div class="result-numbers">
                <span class="result-votes">${cand.votes} ${voteLabel}</span>
                <span class="result-percent">${percent}%</span>
              </div>
            </div>
            <div class="progress-track" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100">
              <div class="progress-fill" style="width: ${percent}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  /**
   * Renders the Admin Dashboard (login gate or full management panel).
   */
  function renderAdminDashboard() {
    const loginPanel = document.getElementById("admin-login-panel");
    const dashPanel = document.getElementById("admin-dashboard-panel");
    const headerControls = document.getElementById("admin-header-controls");

    if (!state.adminLoggedIn) {
      loginPanel.classList.remove("hidden");
      dashPanel.classList.add("hidden");
      headerControls.classList.add("hidden");
      return;
    }

    loginPanel.classList.add("hidden");
    dashPanel.classList.remove("hidden");
    headerControls.classList.remove("hidden");

    const totalVotes = getTotalVotes();
    document.getElementById("admin-stat-voters").textContent = state.voters.length;
    document.getElementById("admin-stat-candidates").textContent = state.candidates.length;
    document.getElementById("admin-stat-votes").textContent = totalVotes;

    // Session status & toggle button
    const badge = document.getElementById("admin-session-badge");
    const toggleBtn = document.getElementById("toggle-voting-btn");
    if (state.votingOpen) {
      badge.className = "status-badge status-open";
      badge.textContent = "Open";
      toggleBtn.textContent = "Close Voting";
      toggleBtn.className = "btn btn-danger btn-sm";
    } else {
      badge.className = "status-badge status-closed";
      badge.textContent = "Closed";
      toggleBtn.textContent = "Open Voting";
      toggleBtn.className = "btn btn-primary btn-sm";
    }

    // Admin mini results breakdown
    const adminResultsEl = document.getElementById("admin-results-list");
    if (state.candidates.length === 0) {
      adminResultsEl.innerHTML = '<p class="muted-text">No candidates added yet.</p>';
    } else {
      const sorted = [...state.candidates].sort((a, b) => b.votes - a.votes);
      adminResultsEl.innerHTML = sorted
        .map((cand) => {
          const pct = totalVotes > 0 ? ((cand.votes / totalVotes) * 100).toFixed(1) : "0.0";
          const voteLabel = cand.votes === 1 ? "vote" : "votes";
          return `
            <div class="admin-result-item">
              <div class="admin-result-head">
                <span>${escapeHtml(cand.name)} (${escapeHtml(cand.id)})</span>
                <span>${cand.votes} ${voteLabel} (${pct}%)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width: ${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    // Manage Candidates Table
    const candTbody = document.getElementById("admin-candidates-tbody");
    if (state.candidates.length === 0) {
      candTbody.innerHTML = `
        <tr>
          <td colspan="5" class="muted-text">No candidates found. Add a candidate above.</td>
        </tr>
      `;
    } else {
      candTbody.innerHTML = state.candidates
        .map(
          (cand) => `
          <tr>
            <td>
              <div class="table-candidate-cell">
                <img
                  src="${escapeHtml(cand.photo || "assets/candidate-1.svg")}"
                  alt="${escapeHtml(cand.name)}"
                  class="table-avatar"
                  onerror="this.onerror=null;this.src='assets/candidate-1.svg'"
                />
                <strong>${escapeHtml(cand.name)}</strong>
              </div>
            </td>
            <td><code>${escapeHtml(cand.id)}</code></td>
            <td>${escapeHtml(cand.intro)}</td>
            <td><strong>${cand.votes}</strong></td>
            <td>
              <button
                type="button"
                class="btn btn-danger btn-sm remove-candidate-btn"
                data-candidate-id="${escapeHtml(cand.id)}"
              >
                Remove
              </button>
            </td>
          </tr>
        `
        )
        .join("");
    }

    // Registered Voters Table
    const votersTbody = document.getElementById("admin-voters-tbody");
    if (state.voters.length === 0) {
      votersTbody.innerHTML = `
        <tr>
          <td colspan="4" class="muted-text">No voters have registered yet.</td>
        </tr>
      `;
    } else {
      votersTbody.innerHTML = state.voters
        .map(
          (voter) => `
          <tr>
            <td><strong>${escapeHtml(voter.name)}</strong></td>
            <td><code>${escapeHtml(voter.voterId)}</code></td>
            <td>${escapeHtml(voter.email)}</td>
            <td>
              ${
                voter.hasVoted
                  ? '<span class="status-badge status-open">Voted</span>'
                  : '<span class="pill-badge">Not Voted</span>'
              }
            </td>
          </tr>
        `
        )
        .join("");
    }
  }

  // -------------------- AUTHENTICATION & REGISTRATION --------------------

  /**
   * Switches between Registration and Login tabs.
   */
  function setAuthTab(mode) {
    const regTab = document.getElementById("tab-register");
    const loginTab = document.getElementById("tab-login");
    const regForm = document.getElementById("register-form");
    const loginForm = document.getElementById("login-form");

    if (mode === "login") {
      regTab.classList.remove("active");
      loginTab.classList.add("active");
      regTab.setAttribute("aria-selected", "false");
      loginTab.setAttribute("aria-selected", "true");
      regForm.classList.add("hidden");
      loginForm.classList.remove("hidden");
    } else {
      loginTab.classList.remove("active");
      regTab.classList.add("active");
      loginTab.setAttribute("aria-selected", "false");
      regTab.setAttribute("aria-selected", "true");
      loginForm.classList.add("hidden");
      regForm.classList.remove("hidden");
    }
  }

  /**
   * Clears validation error messages on the registration form.
   */
  function clearRegisterErrors() {
    ["name", "voter-id", "email", "password"].forEach((field) => {
      const input = document.getElementById(`reg-${field}`);
      const err = document.getElementById(`err-reg-${field}`);
      if (input) input.classList.remove("input-error");
      if (err) err.textContent = "";
    });
    hideAlert("register-alert");
  }

  /**
   * Handles voter registration form submission with strict validation.
   */
  function handleRegistration(event) {
    event.preventDefault();
    clearRegisterErrors();

    const nameInput = document.getElementById("reg-name");
    const voterIdInput = document.getElementById("reg-voter-id");
    const emailInput = document.getElementById("reg-email");
    const passwordInput = document.getElementById("reg-password");

    const name = nameInput.value.trim();
    const voterId = voterIdInput.value.trim().toUpperCase();
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    let isValid = true;

    // Validate Name
    if (name.length < 2 || !/^[A-Za-z\s.'-]+$/.test(name)) {
      nameInput.classList.add("input-error");
      document.getElementById("err-reg-name").textContent =
        "Please enter a valid full name (at least 2 letters).";
      isValid = false;
    }

    // Validate Voter ID
    if (!/^[A-Za-z0-9_-]{4,15}$/.test(voterId)) {
      voterIdInput.classList.add("input-error");
      document.getElementById("err-reg-voter-id").textContent =
        "Voter ID must be 4-15 alphanumeric characters (no spaces).";
      isValid = false;
    } else if (state.voters.some((v) => v.voterId.toUpperCase() === voterId)) {
      voterIdInput.classList.add("input-error");
      document.getElementById("err-reg-voter-id").textContent =
        "This Voter ID is already registered. Please log in instead.";
      isValid = false;
    }

    // Validate Email
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(email)) {
      emailInput.classList.add("input-error");
      document.getElementById("err-reg-email").textContent =
        "Please enter a valid email address.";
      isValid = false;
    } else if (state.voters.some((v) => v.email.toLowerCase() === email)) {
      emailInput.classList.add("input-error");
      document.getElementById("err-reg-email").textContent =
        "This email address is already registered.";
      isValid = false;
    }

    // Validate Password
    if (password.length < 6) {
      passwordInput.classList.add("input-error");
      document.getElementById("err-reg-password").textContent =
        "Password must be at least 6 characters long.";
      isValid = false;
    }

    if (!isValid) {
      showAlert("register-alert", "Please fix the highlighted fields above.", "danger");
      return;
    }

    // Create and persist new voter record
    const newVoter = {
      name,
      voterId,
      email,
      password,
      hasVoted: false,
      votedCandidateId: null,
      registeredAt: new Date().toISOString()
    };

    state.voters.push(newVoter);
    saveVoters();

    // Automatically log in the newly registered voter
    state.currentVoterId = newVoter.voterId;
    writeStorage(STORAGE_KEYS.CURRENT_VOTER, state.currentVoterId);

    event.target.reset();
    showToast(`Welcome, ${newVoter.name}! Registration complete.`, "success");
    navigateTo("vote");
  }

  /**
   * Handles registered voter login.
   */
  function handleVoterLogin(event) {
    event.preventDefault();
    hideAlert("login-alert");
    document.getElementById("err-login-identifier").textContent = "";
    document.getElementById("err-login-password").textContent = "";

    const identifier = document.getElementById("login-identifier").value.trim().toLowerCase();
    const password = document.getElementById("login-password").value;

    if (!identifier) {
      document.getElementById("err-login-identifier").textContent =
        "Please enter your Voter ID or Email.";
      return;
    }
    if (!password) {
      document.getElementById("err-login-password").textContent =
        "Please enter your password.";
      return;
    }

    const matchedVoter = state.voters.find(
      (v) =>
        v.voterId.toLowerCase() === identifier ||
        v.email.toLowerCase() === identifier
    );

    if (!matchedVoter || matchedVoter.password !== password) {
      showAlert("login-alert", "Invalid Voter ID/Email or password.", "danger");
      return;
    }

    state.currentVoterId = matchedVoter.voterId;
    writeStorage(STORAGE_KEYS.CURRENT_VOTER, state.currentVoterId);

    event.target.reset();
    showToast(`Signed in as ${matchedVoter.name} (${matchedVoter.voterId}).`, "success");
    navigateTo("vote");
  }

  /**
   * Logs out the current voter.
   */
  function logoutVoter() {
    state.currentVoterId = null;
    state.selectedCandidateId = null;
    writeStorage(STORAGE_KEYS.CURRENT_VOTER, null);
    const nav = document.getElementById("main-nav");
    const menuBtn = document.getElementById("mobile-menu-btn");
    if (nav) nav.classList.remove("open");
    if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
    showToast("You have logged out.");
    renderAll();
  }

  // -------------------- VOTING ACTIONS --------------------

  /**
   * Handles ballot submission by opening a confirmation dialog first.
   */
  function handleVoteSubmit(event) {
    event.preventDefault();

    if (!state.votingOpen) {
      showToast("Voting is currently closed.", "error");
      return;
    }

    const voter = getCurrentVoter();
    if (!voter) {
      showToast("Please log in as a voter first.", "error");
      navigateTo("register");
      return;
    }

    if (voter.hasVoted) {
      showToast("Duplicate voting is not allowed.", "error");
      renderVotePage();
      return;
    }

    const candidate = state.candidates.find((c) => c.id === state.selectedCandidateId);
    if (!candidate) {
      showToast("Please select a candidate before submitting.", "error");
      return;
    }

    // Show confirmation message before recording vote
    openConfirmModal(
      "Confirm Your Vote",
      `Are you sure you want to cast your vote for ${candidate.name} (${candidate.id})? This action cannot be undone.`,
      "Confirm & Submit Vote",
      () => {
        finalizeVote(voter.voterId, candidate.id);
      }
    );
  }

  /**
   * Records the vote in state & localStorage and prevents duplicate voting.
   */
  function finalizeVote(voterId, candidateId) {
    const voter = state.voters.find(
      (v) => v.voterId.toLowerCase() === voterId.toLowerCase()
    );
    const candidate = state.candidates.find((c) => c.id === candidateId);

    if (!voter || !candidate || voter.hasVoted || !state.votingOpen) {
      showToast("Unable to process vote.", "error");
      renderAll();
      return;
    }

    candidate.votes = (Number(candidate.votes) || 0) + 1;
    voter.hasVoted = true;
    voter.votedCandidateId = candidate.id;
    voter.votedAt = new Date().toISOString();

    state.selectedCandidateId = null;
    saveCandidates();
    saveVoters();

    showToast(`Vote submitted for ${candidate.name}!`, "success");
    renderAll();
  }

  // -------------------- ADMIN ACTIONS --------------------

  /**
   * Authenticates the admin user.
   */
  function handleAdminLogin(event) {
    event.preventDefault();
    hideAlert("admin-login-alert");

    const username = document.getElementById("admin-username").value.trim();
    const password = document.getElementById("admin-password").value;

    if (
      username === ADMIN_CREDENTIALS.username &&
      password === ADMIN_CREDENTIALS.password
    ) {
      state.adminLoggedIn = true;
      writeStorage(STORAGE_KEYS.ADMIN_SESSION, true);
      event.target.reset();
      showToast("Admin signed in successfully.", "success");
      renderAdminDashboard();
    } else {
      showAlert("admin-login-alert", "Invalid admin username or password.", "danger");
    }
  }

  /**
   * Logs out of the admin dashboard.
   */
  function logoutAdmin() {
    state.adminLoggedIn = false;
    writeStorage(STORAGE_KEYS.ADMIN_SESSION, false);
    showToast("Admin logged out.");
    renderAdminDashboard();
  }

  /**
   * Toggles the voting session between Open and Closed.
   */
  function toggleVotingSession() {
    state.votingOpen = !state.votingOpen;
    writeStorage(STORAGE_KEYS.VOTING_OPEN, state.votingOpen);
    showToast(
      state.votingOpen ? "Voting session is now OPEN." : "Voting session is now CLOSED.",
      "success"
    );
    renderAll();
  }

  /**
   * Adds a new candidate from the Admin Dashboard.
   */
  function handleAddCandidate(event) {
    event.preventDefault();
    hideAlert("add-candidate-alert");

    const name = document.getElementById("cand-name").value.trim();
    const id = document.getElementById("cand-id").value.trim().toUpperCase();
    const intro = document.getElementById("cand-intro").value.trim();
    const photo = document.getElementById("cand-photo").value;

    if (name.length < 2) {
      showAlert("add-candidate-alert", "Candidate name must be at least 2 characters.", "danger");
      return;
    }

    if (!/^[A-Za-z0-9_-]{3,15}$/.test(id)) {
      showAlert(
        "add-candidate-alert",
        "Candidate ID must be 3-15 characters (letters, numbers, - or _).",
        "danger"
      );
      return;
    }

    if (state.candidates.some((c) => c.id.toUpperCase() === id)) {
      showAlert("add-candidate-alert", `Candidate ID "${id}" already exists.`, "danger");
      return;
    }

    if (intro.length < 5) {
      showAlert(
        "add-candidate-alert",
        "Please provide a short introduction (at least 5 characters).",
        "danger"
      );
      return;
    }

    state.candidates.push({
      id,
      name,
      intro,
      photo,
      votes: 0
    });
    saveCandidates();

    event.target.reset();
    showAlert("add-candidate-alert", `Candidate ${name} (${id}) added.`, "success");
    showToast(`Added candidate ${name}.`, "success");
    renderAll();
  }

  /**
   * Removes a candidate after confirmation.
   */
  function requestRemoveCandidate(candidateId) {
    const cand = state.candidates.find((c) => c.id === candidateId);
    if (!cand) return;

    openConfirmModal(
      "Remove Candidate",
      `Are you sure you want to remove ${cand.name} (${cand.id}) from the election?`,
      "Remove Candidate",
      () => {
        state.candidates = state.candidates.filter((c) => c.id !== candidateId);
        if (state.selectedCandidateId === candidateId) {
          state.selectedCandidateId = null;
        }
        saveCandidates();
        showToast(`Removed candidate ${cand.name}.`);
        renderAll();
      }
    );
  }

  /**
   * Resets all demo data back to initial default state.
   */
  function requestResetDemoData() {
    openConfirmModal(
      "Reset Demo Data",
      "This will clear all registered voters, reset vote counts to zero, restore the 4 sample candidates, and open voting. Continue?",
      "Reset Data",
      () => {
        state.candidates = DEFAULT_CANDIDATES.map((c) => ({ ...c }));
        state.voters = [];
        state.votingOpen = true;
        state.currentVoterId = null;
        state.selectedCandidateId = null;

        writeStorage(STORAGE_KEYS.CANDIDATES, state.candidates);
        writeStorage(STORAGE_KEYS.VOTERS, state.voters);
        writeStorage(STORAGE_KEYS.VOTING_OPEN, true);
        writeStorage(STORAGE_KEYS.CURRENT_VOTER, null);

        showToast("Demo data has been reset.", "success");
        renderAll();
      }
    );
  }

  // -------------------- EVENT LISTENERS --------------------

  function bindEvents() {
    // Mobile menu toggle
    const mobileMenuBtn = document.getElementById("mobile-menu-btn");
    const mainNav = document.getElementById("main-nav");
    mobileMenuBtn.addEventListener("click", () => {
      const expanded = mainNav.classList.toggle("open");
      mobileMenuBtn.setAttribute("aria-expanded", String(expanded));
    });

    // Global click delegation for navigation links & dynamic buttons
    document.addEventListener("click", (event) => {
      const navLink = event.target.closest("[data-page]");
      if (navLink) {
        event.preventDefault();
        navigateTo(navLink.dataset.page);
        return;
      }

      const pageTargetBtn = event.target.closest("[data-page-target]");
      if (pageTargetBtn) {
        event.preventDefault();
        navigateTo(pageTargetBtn.dataset.pageTarget);
        return;
      }

      const brandLink = event.target.closest("[data-nav]");
      if (brandLink) {
        event.preventDefault();
        navigateTo(brandLink.dataset.nav);
        return;
      }

      // Select Candidate button from Candidates page
      const selectCandBtn = event.target.closest(".select-candidate-btn");
      if (selectCandBtn) {
        state.selectedCandidateId = selectCandBtn.dataset.candidateId;
        navigateTo("vote");
        return;
      }

      // Remove Candidate button in Admin table
      const removeCandBtn = event.target.closest(".remove-candidate-btn");
      if (removeCandBtn) {
        requestRemoveCandidate(removeCandBtn.dataset.candidateId);
        return;
      }
    });

    // Home "Start Voting" button
    document.getElementById("start-voting-btn").addEventListener("click", () => {
      navigateTo("vote");
    });

    // Header & Receipt Logout / Switch Voter buttons
    document.getElementById("header-logout-btn").addEventListener("click", logoutVoter);
    document.getElementById("switch-voter-btn").addEventListener("click", () => {
      logoutVoter();
      setAuthTab("login");
      navigateTo("register");
    });

    // Registration / Login Tabs
    document.getElementById("tab-register").addEventListener("click", () => setAuthTab("register"));
    document.getElementById("tab-login").addEventListener("click", () => setAuthTab("login"));

    // Forms
    document.getElementById("register-form").addEventListener("submit", handleRegistration);
    document.getElementById("login-form").addEventListener("submit", handleVoterLogin);
    document.getElementById("ballot-form").addEventListener("submit", handleVoteSubmit);
    document.getElementById("admin-login-form").addEventListener("submit", handleAdminLogin);
    document.getElementById("add-candidate-form").addEventListener("submit", handleAddCandidate);

    // Ballot candidate radio selection
    document.getElementById("vote-candidates-list").addEventListener("change", (event) => {
      if (event.target.name === "ballotCandidate") {
        state.selectedCandidateId = event.target.value;
        document.querySelectorAll(".ballot-option").forEach((card) => {
          const input = card.querySelector("input[type='radio']");
          card.classList.toggle("selected", Boolean(input && input.checked));
        });
        updateBallotFooter();
      }
    });

    // Results refresh button
    document.getElementById("refresh-results-btn").addEventListener("click", () => {
      renderResults();
      showToast("Results refreshed.");
    });

    // Admin controls
    document.getElementById("toggle-voting-btn").addEventListener("click", toggleVotingSession);
    document.getElementById("admin-logout-btn").addEventListener("click", logoutAdmin);
    document.getElementById("reset-demo-btn").addEventListener("click", requestResetDemoData);

    // Confirmation modal buttons
    document.getElementById("modal-cancel-btn").addEventListener("click", closeConfirmModal);
    document.getElementById("modal-confirm-btn").addEventListener("click", () => {
      const callback = pendingModalConfirm;
      closeConfirmModal();
      if (typeof callback === "function") {
        callback();
      }
    });

    // Close modal when clicking backdrop or pressing Escape
    document.getElementById("confirm-modal").addEventListener("click", (event) => {
      if (event.target.id === "confirm-modal") {
        closeConfirmModal();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeConfirmModal();
      }
    });

    // Browser hash navigation support
    window.addEventListener("hashchange", () => {
      const page = window.location.hash.replace("#", "") || "home";
      if (page !== state.currentPage) {
        navigateTo(page);
      }
    });
  }

  // -------------------- INITIALIZATION --------------------

  function initApp() {
    initializeData();
    bindEvents();

    const initialHash = window.location.hash.replace("#", "") || "home";
    navigateTo(initialHash);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
  } else {
    initApp();
  }
})();
