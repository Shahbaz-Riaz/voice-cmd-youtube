
// Runs on https://www.youtube.com/* and listens for voice commands using the Web Speech API.

(function () {
  // Prevent running twice if the script is somehow injected more than once.
  if (window.__youtubeVoiceControlLoaded) {
    return;
  }
  window.__youtubeVoiceControlLoaded = true;

  // =========================================================================
  // 1. DEFENSIVE SELECTORS (with fallbacks in case YouTube changes its HTML)
  // =========================================================================

  // Try multiple selectors in order and return the first matching element.
  function findFirstElement(selectors) {
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        return element;
      }
    }
    return null;
  }

  // Check if an element has non-zero visible dimensions on screen.
  function isElementVisible(element) {
    if (!element) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }
    const style = window.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  }

  // Find the active YouTube <video> element on the page (ignoring hidden/cached players).
  function getVideoElement() {
    const selectorGroups = [
      // Active YouTube Short
      "ytd-reel-video-renderer[is-active] video, #shorts-player video",
      // Main YouTube watch page player
      "#movie_player video.html5-main-video, #movie_player video",
      // Miniplayer (when docked)
      "ytd-miniplayer video",
      // Any other visible video on the page
      "video.html5-main-video, ytd-player video, video",
    ];

    for (const selector of selectorGroups) {
      const candidates = Array.from(document.querySelectorAll(selector)).filter(
        isElementVisible
      );

      if (candidates.length > 0) {
        // Prefer a video that is already playing or has media loaded, otherwise largest visible.
        const playing = candidates.find((v) => !v.paused);
        if (playing) {
          return playing;
        }

        const loaded = candidates.find((v) => v.readyState > 0);
        if (loaded) {
          return loaded;
        }

        candidates.sort((a, b) => {
          const rectA = a.getBoundingClientRect();
          const rectB = b.getBoundingClientRect();
          return rectB.width * rectB.height - rectA.width * rectA.height;
        });
        return candidates[0];
      }
    }

    return null;
  }

  // Fallback: find the Play/Pause button for a specific player (or any visible one).
  function getPlayButton(video) {
    const player = video
      ? video.closest("#movie_player, #shorts-player, ytd-player, ytd-miniplayer")
      : null;

    const scopes = player ? [player, document] : [document];
    const selectors = [
      ".ytp-play-button",
      "button.ytp-play-button",
      "button[aria-label*='Play']",
      "button[aria-label*='Pause']",
    ];

    for (const scope of scopes) {
      for (const selector of selectors) {
        const button = scope.querySelector(selector);
        if (isElementVisible(button)) {
          return button;
        }
      }
    }
    return null;
  }

  // Check if an element is currently visible and clickable.
  function isClickable(element) {
    if (!isElementVisible(element)) {
      return false;
    }
    return element.getAttribute("aria-disabled") !== "true";
  }

  // =========================================================================
  // 2. COMMAND ACTIONS
  // =========================================================================

  function playVideo() {
    const video = getVideoElement();

    if (video) {
      if (video.paused) {
        // Try playing directly first; if browser blocks it or fails, try clicking Play.
        video.play().catch(() => {
          const button = getPlayButton(video);
          if (button) {
            button.click();
          }
          if (video.paused) {
            updateBadgeStatus(
              "Click the video once to allow voice playback.",
              true
            );
          }
        });
      }
      return;
    }

    // Fallback when no <video> element is found directly.
    const button = getPlayButton(null);
    if (button) {
      const label = (button.getAttribute("aria-label") || "").toLowerCase();
      if (label.includes("play")) {
        button.click();
      }
    }
  }

  function pauseVideo() {
    const video = getVideoElement();

    if (video) {
      if (!video.paused) {
        video.pause();
      }
      // If still not paused (e.g., player intercepted), fall back to Pause button.
      if (!video.paused) {
        const button = getPlayButton(video);
        if (button) {
          button.click();
        }
      }
      return;
    }

    // Fallback when no <video> element is found directly.
    const button = getPlayButton(null);
    if (button) {
      const label = (button.getAttribute("aria-label") || "").toLowerCase();
      if (label.includes("pause")) {
        button.click();
      }
    }
  }

  // Smoothly scroll up or down by roughly 70% of the visible screen height.
  function scrollPage(direction) {
    const distance = Math.round(window.innerHeight * 0.7) * direction;
    window.scrollBy({ top: distance, behavior: "smooth" });
  }

  // Go to the next video (regular player or Shorts).
  function nextVideo() {
    const nextButton = findFirstElement([
      ".ytp-next-button",
      "a.ytp-next-button",
      "#movie_player .ytp-next-button",
      "#navigation-button-down button",
      "button[aria-label='Next video']",
    ]);

    if (isClickable(nextButton)) {
      nextButton.click();
    }
  }

  // Go to the previous video, or fall back to browser Back if none exists in the player.
  function previousVideo() {
    const prevButton = findFirstElement([
      ".ytp-prev-button",
      "a.ytp-prev-button",
      "#movie_player .ytp-prev-button",
      "#navigation-button-up button",
      "button[aria-label='Previous video']",
    ]);

    if (isClickable(prevButton)) {
      prevButton.click();
      return;
    }

    window.history.back();
  }

  // Toggle fullscreen using YouTube's button first, with standard Fullscreen API fallback.
  function toggleFullScreen() {
    const fullScreenButton = findFirstElement([
      ".ytp-fullscreen-button",
      "button.ytp-fullscreen-button",
      "#movie_player button[aria-label*='Full screen']",
      "#movie_player button[aria-label*='Exit full screen']",
    ]);

    if (fullScreenButton) {
      fullScreenButton.click();
      return;
    }

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }

    const player =
      document.getElementById("movie_player") || getVideoElement();
    if (player && player.requestFullscreen) {
      player.requestFullscreen().catch(() => {});
    }
  }

  // Jump forward or backward by a number of seconds.
  function seekVideo(seconds) {
    const video = getVideoElement();
    if (!video) {
      return;
    }

    let nextTime = video.currentTime + seconds;
    if (Number.isFinite(video.duration)) {
      nextTime = Math.min(nextTime, video.duration);
    }
    video.currentTime = Math.max(0, nextTime);
  }

  // Adjust volume up or down (volume in HTML5 video goes from 0.0 to 1.0).
  function changeVolume(delta) {
    const video = getVideoElement();
    if (!video) {
      return;
    }

    // If the user turns volume up while muted, unmute so they can hear it.
    if (delta > 0 && video.muted) {
      video.muted = false;
    }

    const updatedVolume = Number((video.volume + delta).toFixed(2));
    video.volume = Math.min(1, Math.max(0, updatedVolume));
  }

  // Mute or unmute the video.
  function toggleMute() {
    const video = getVideoElement();
    if (video) {
      video.muted = !video.muted;
      return;
    }

    const muteButton = findFirstElement([
      ".ytp-mute-button",
      "button.ytp-mute-button",
    ]);
    if (muteButton) {
      muteButton.click();
    }
  }

  // Go to the YouTube Home page (using the YouTube logo for fast SPA navigation).
  function goHome() {
    hideNumbers();

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    const homeLink = findFirstElement([
      "ytd-topbar-logo-renderer a#logo[href='/']",
      "a#logo[href='/']",
      "a[title='YouTube Home']",
    ]);

    if (homeLink && isElementVisible(homeLink)) {
      homeLink.click();
      setTimeout(() => {
        if (window.location.pathname !== "/") {
          window.location.href = "https://www.youtube.com/";
        }
      }, 150);
      return;
    }

    window.location.href = "https://www.youtube.com/";
  }

  // Click YouTube's Skip Ad button if one is currently visible and ready.
  function skipAd() {
    const selectors = [
      ".ytp-skip-ad-button",
      "button.ytp-skip-ad-button",
      ".ytp-ad-skip-button-modern",
      "button.ytp-ad-skip-button-modern",
      ".ytp-ad-skip-button",
      "button.ytp-ad-skip-button",
      ".ytp-ad-skip-button-slot button",
      "[id^='skip-button'] button",
      "#movie_player .video-ads button[aria-label*='Skip']",
    ];

    const player = document.getElementById("movie_player");
    const scopes = player ? [player, document] : [document];

    for (const scope of scopes) {
      for (const selector of selectors) {
        const button = scope.querySelector(selector);
        if (button && isClickable(button) && !button.disabled) {
          button.click();
          return;
        }
      }
    }
  }

  // Stores badge number -> clickable video <a> link (e.g., 5 -> <a>).
  const numberedVideos = new Map();

  // Remove all numbered thumbnail badges from the page.
  function hideNumbers() {
    const existingLayer = document.getElementById(
      "yt-voice-control-numbers-layer"
    );
    if (existingLayer) {
      existingLayer.remove();
    }
    numberedVideos.clear();
  }

  // Check if an element is currently visible inside the browser viewport.
  function isVisibleInViewport(element) {
    const rect = element.getBoundingClientRect();
    if (rect.width < 60 || rect.height < 40) {
      return false;
    }

    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }

    return (
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth
    );
  }

  // Find visible video thumbnail items ({ link, box }) using defensive selectors.
  function getVisibleThumbnailItems() {
    const cardSelector = [
      "ytd-rich-item-renderer",
      "ytd-video-renderer",
      "ytd-compact-video-renderer",
      "ytd-grid-video-renderer",
      "ytd-playlist-video-renderer",
      "ytd-playlist-panel-video-renderer",
      "yt-lockup-view-model",
      "ytm-shorts-lockup-view-model",
      "ytd-reel-item-renderer",
    ].join(", ");

    const items = [];
    const seenCards = new Set();
    const seenLinks = new Set();

    // 1) Scan video cards first (handles both classic ytd-thumbnail and newer yt-lockup-view-model).
    const cards = document.querySelectorAll(cardSelector);
    for (const card of cards) {
      if (seenCards.has(card)) {
        continue;
      }

      const link = findFirstElementIn(card, [
        "a#thumbnail[href*='/watch']",
        "a#thumbnail[href*='/shorts/']",
        "a[href*='/watch']",
        "a[href*='/shorts/']",
      ]);
      if (!link || !link.href) {
        continue;
      }

      const box =
        findFirstElementIn(card, [
          "ytd-thumbnail",
          "yt-thumbnail-view-model",
          "a#thumbnail",
          "img",
        ]) || link;

      if (!isVisibleInViewport(box)) {
        continue;
      }

      seenCards.add(card);
      seenLinks.add(link);
      items.push({ link, box });
    }

    // 2) Fallback for standalone thumbnail links (e.g., player endscreen videowall).
    const standaloneLinks = document.querySelectorAll(
      [
        "ytd-thumbnail a#thumbnail[href]",
        "a.ytp-videowall-still[href*='/watch']",
        "a[href*='/watch?v=']",
        "a[href*='/shorts/']",
      ].join(", ")
    );

    for (const link of standaloneLinks) {
      if (seenLinks.has(link) || !link.href) {
        continue;
      }

      const card = link.closest(cardSelector);
      if (card && seenCards.has(card)) {
        continue;
      }

      const hasThumbnailMedia = Boolean(
        link.querySelector(
          "img, yt-image, yt-img-shadow, yt-thumbnail-view-model"
        ) || link.closest("ytd-thumbnail, yt-thumbnail-view-model")
      );
      if (!hasThumbnailMedia || !isVisibleInViewport(link)) {
        continue;
      }

      if (card) {
        seenCards.add(card);
      }
      seenLinks.add(link);
      items.push({ link, box: link });
    }

    return items;
  }

  // Helper to find the first matching element inside a parent container.
  function findFirstElementIn(parent, selectors) {
    for (const selector of selectors) {
      const element = parent.querySelector(selector);
      if (element) {
        return element;
      }
    }
    return null;
  }

  // Put numbered badges over all visible video thumbnails.
  function showNumbers() {
    hideNumbers();

    const items = getVisibleThumbnailItems();
    if (items.length === 0) {
      return;
    }

    // Create a single overlay container on <body> so we don't alter YouTube's thumbnail DOM.
    const layer = document.createElement("div");
    layer.id = "yt-voice-control-numbers-layer";
    Object.assign(layer.style, {
      position: "absolute",
      top: "0",
      left: "0",
      width: "0",
      height: "0",
      zIndex: "2147483646",
      pointerEvents: "none",
    });

    items.forEach(({ link, box }, index) => {
      const number = index + 1;
      const rect = box.getBoundingClientRect();

      const badge = document.createElement("div");
      badge.textContent = String(number);
      Object.assign(badge.style, {
        position: "absolute",
        top: `${Math.round(rect.top + window.scrollY + 6)}px`,
        left: `${Math.round(rect.left + window.scrollX + 6)}px`,
        minWidth: "26px",
        height: "26px",
        padding: "0 7px",
        borderRadius: "13px",
        backgroundColor: "#dc2626",
        color: "#ffffff",
        border: "2px solid #ffffff",
        boxShadow: "0 2px 6px rgba(0, 0, 0, 0.55)",
        fontFamily: "Roboto, Arial, sans-serif",
        fontSize: "14px",
        fontWeight: "700",
        lineHeight: "22px",
        textAlign: "center",
        boxSizing: "border-box",
      });

      layer.appendChild(badge);
      numberedVideos.set(number, { link, href: link.href });
    });

    document.body.appendChild(layer);
  }

  // Open the video matching the spoken badge number (e.g., "click 5").
  function clickNumberedVideo(number) {
    const entry = numberedVideos.get(number);
    if (!entry) {
      return;
    }

    const { link, href } = entry;
    const targetUrl = href || (link && link.href);
    const urlBefore = window.location.href;

    hideNumbers();

    if (link && link.isConnected) {
      link.click();
    }

    // Fallback: if YouTube's SPA router ignores a synthetic click, navigate directly.
    if (targetUrl) {
      setTimeout(() => {
        if (window.location.href === urlBefore) {
          window.location.href = targetUrl;
        }
      }, 150);
    }
  }

  // Convert spoken number words (like "five", "5th", or "5") into an integer, or null if invalid.
  function parseSpokenNumber(rawWord) {
    // Strip ordinal suffixes like "1st", "2nd", "3rd", "5th" and "#".
    const word = rawWord.replace(/^#/, "").replace(/(st|nd|rd|th)$/i, "");

    const numberWords = {
      one: 1,
      won: 1,
      first: 1,
      two: 2,
      to: 2,
      too: 2,
      second: 2,
      three: 3,
      tree: 3,
      third: 3,
      four: 4,
      for: 4,
      fourth: 4,
      five: 5,
      fifth: 5,
      six: 6,
      sixth: 6,
      seven: 7,
      seventh: 7,
      eight: 8,
      ate: 8,
      eighth: 8,
      nine: 9,
      ninth: 9,
      ten: 10,
      tenth: 10,
      eleven: 11,
      twelve: 12,
      thirteen: 13,
      fourteen: 14,
      fifteen: 15,
      sixteen: 16,
      seventeen: 17,
      eighteen: 18,
      nineteen: 19,
      twenty: 20,
    };

    if (/^\d+$/.test(word)) {
      return Number.parseInt(word, 10);
    }
    return numberWords[word] || null;
  }

  // =========================================================================
  // 3. EASY-TO-EDIT COMMANDS OBJECT
  // =========================================================================
  // Add new voice phrases on the left and the function to run on the right.
  const COMMANDS = {
    "play video": playVideo,
    "stop video": pauseVideo,
    "scroll down": () => scrollPage(1),
    "scroll up": () => scrollPage(-1),
    next: nextVideo,
    previous: previousVideo,
    "full screen": toggleFullScreen,
    fullscreen: toggleFullScreen,
    forward: () => seekVideo(10),
    backward: () => seekVideo(-10),
    "volume up": () => changeVolume(0.1),
    "volume down": () => changeVolume(-0.1),
    mute: toggleMute,
    home: goHome,
    skip: skipAd,
    "show numbers": showNumbers,
    "hide numbers": hideNumbers,
    click: clickNumberedVideo,
  };

  // Clean up spoken text and run a matching command if one is found.
  function handleTranscript(rawText) {
    const cleanText = rawText
      .toLowerCase()
      .trim()
      .replace(/[.,!?]+$/g, "");

    if (!cleanText) {
      return;
    }

    // Handle "click <number>" (e.g., "click 5", "click #5", "click on five", "click number 5").
    const clickMatch = cleanText.match(
      /\bclick\s+(?:(?:on|the|number|video|#)\s+)*(#?[a-z0-9]+)\b/
    );
    if (clickMatch && COMMANDS.click) {
      const targetNumber = parseSpokenNumber(clickMatch[1]);
      if (targetNumber !== null) {
        COMMANDS.click(targetNumber);
      }
      return;
    }

    // Check for an exact phrase match (e.g., "play", "show numbers").
    if (COMMANDS[cleanText] && cleanText !== "click") {
      COMMANDS[cleanText]();
      return;
    }

    // Otherwise, check if any command phrase appears as whole words (e.g., "please pause").
    // Longer phrases are checked first so multi-word commands take priority.
    const phrases = Object.keys(COMMANDS)
      .filter((phrase) => phrase !== "click")
      .sort((a, b) => b.length - a.length);

    for (const phrase of phrases) {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = new RegExp(`\\b${escaped}\\b`, "i");
      if (pattern.test(cleanText)) {
        COMMANDS[phrase]();
        return;
      }
    }
  }

  // =========================================================================
  // 4. STATUS BADGE UI (bottom-left of the YouTube page)
  // =========================================================================

  function createStatusBadge() {
    // Reuse existing badge if already created.
    const existing = document.getElementById("yt-voice-control-badge");
    if (existing) {
      return existing;
    }

    const badge = document.createElement("div");
    badge.id = "yt-voice-control-badge";

    // Basic inline styles so we don't depend on external CSS files.
    Object.assign(badge.style, {
      position: "fixed",
      bottom: "16px",
      left: "16px",
      zIndex: "2147483647",
      backgroundColor: "rgba(18, 18, 18, 0.9)",
      color: "#ffffff",
      border: "1px solid rgba(255, 255, 255, 0.2)",
      borderRadius: "8px",
      padding: "8px 12px",
      fontFamily: "Roboto, Arial, sans-serif",
      fontSize: "12px",
      lineHeight: "1.4",
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.35)",
      maxWidth: "280px",
      pointerEvents: "auto",
      userSelect: "none",
    });

    // Top row: colored status dot + status message.
    const statusRow = document.createElement("div");
    Object.assign(statusRow.style, {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontWeight: "600",
    });

    const dot = document.createElement("span");
    dot.id = "yt-voice-control-dot";
    Object.assign(dot.style, {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      backgroundColor: "#22c55e",
      flexShrink: "0",
    });

    const statusText = document.createElement("span");
    statusText.id = "yt-voice-control-status";
    statusText.textContent = "Starting...";

    statusRow.appendChild(dot);
    statusRow.appendChild(statusText);

    // Bottom row: last heard phrase.
    const phraseText = document.createElement("div");
    phraseText.id = "yt-voice-control-phrase";
    Object.assign(phraseText.style, {
      marginTop: "4px",
      color: "#cccccc",
      fontSize: "11px",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    });
    phraseText.textContent = "Last heard: —";

    badge.appendChild(statusRow);
    badge.appendChild(phraseText);

    document.body.appendChild(badge);
    return badge;
  }

  function updateBadgeStatus(message, isError) {
    createStatusBadge();
    const dot = document.getElementById("yt-voice-control-dot");
    const statusText = document.getElementById("yt-voice-control-status");
    const badge = document.getElementById("yt-voice-control-badge");

    if (statusText) {
      statusText.textContent = message;
    }

    if (dot && badge) {
      if (isError) {
        dot.style.backgroundColor = "#ef4444";
        badge.style.borderColor = "rgba(239, 68, 68, 0.7)";
        badge.style.cursor = "pointer";
      } else {
        dot.style.backgroundColor = "#22c55e";
        badge.style.borderColor = "rgba(255, 255, 255, 0.2)";
        badge.style.cursor = "default";
      }
    }
  }

  function updateLastPhrase(phrase) {
    createStatusBadge();
    const phraseText = document.getElementById("yt-voice-control-phrase");
    if (phraseText) {
      phraseText.textContent = `Last heard: "${phrase}"`;
    }
  }

  // =========================================================================
  // 5. WEB SPEECH API SETUP (webkitSpeechRecognition)
  // =========================================================================

  function initVoiceControl() {
    createStatusBadge();

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      updateBadgeStatus(
        "Voice recognition is not supported in this browser.",
        true
      );
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true; // Keep listening across pauses
    recognition.interimResults = false; // Only act on finished phrases
    recognition.lang = "en-US"; // Listen for US English

    let shouldRestart = true;
    let restartTimer = null;

    function startListening() {
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }

      try {
        recognition.start();
      } catch (err) {
        // Ignore "already started" errors if start() is called while active.
        if (err && err.name !== "InvalidStateError") {
          updateBadgeStatus(`Could not start mic: ${err.message}`, true);
        }
      }
    }

    recognition.onstart = function () {
      updateBadgeStatus("Listening...", false);
    };

    recognition.onresult = function (event) {
      // Read all newly finalized phrases since the last event.
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result || !result.isFinal) {
          continue;
        }

        const transcript = result[0].transcript.trim();
        if (!transcript) {
          continue;
        }

        updateLastPhrase(transcript);
        handleTranscript(transcript);
      }
    };

    recognition.onerror = function (event) {
      const error = event.error;

      // Mic permission denied by the user or browser policy.
      if (error === "not-allowed" || error === "service-not-allowed") {
        shouldRestart = false;
        updateBadgeStatus(
          "Mic access denied. Allow mic for YouTube & click here to retry.",
          true
        );
        return;
      }

      // No microphone hardware detected.
      if (error === "audio-capture") {
        shouldRestart = false;
        updateBadgeStatus(
          "No microphone found. Connect a mic & click here to retry.",
          true
        );
        return;
      }

      // "no-speech" just means silence; onend will restart automatically.
      if (error === "no-speech" || error === "aborted") {
        return;
      }

      updateBadgeStatus(`Voice error (${error}). Retrying...`, true);
    };

    // Auto-restart whenever recognition ends (e.g., after silence or browser timeout).
    recognition.onend = function () {
      if (!shouldRestart) {
        return;
      }

      restartTimer = setTimeout(() => {
        startListening();
      }, 300);
    };

    // Allow the user to click the badge to retry if mic permission was fixed.
    const badge = document.getElementById("yt-voice-control-badge");
    if (badge) {
      badge.addEventListener("click", () => {
        if (!shouldRestart) {
          shouldRestart = true;
          updateBadgeStatus("Restarting mic...", false);
          startListening();
        }
      });
    }

    // Clear thumbnail number badges when navigating to a new YouTube page.
    window.addEventListener("yt-navigate-finish", hideNumbers);

    startListening();
  }

  // Wait until document.body is ready before adding the badge and starting.
  if (document.body) {
    initVoiceControl();
  } else {
    window.addEventListener("DOMContentLoaded", initVoiceControl);
  }
})();
