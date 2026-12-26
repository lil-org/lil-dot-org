document.documentElement.classList.add("is-settling-viewport");

function showWhenViewportSettles() {
  const readHeight = () =>
    Math.round(window.visualViewport?.height || window.innerHeight || 0);
  const startedAt = performance.now();
  let lastHeight = readHeight();
  let stableFrames = 0;

  function tick() {
    const height = readHeight();
    const elapsed = performance.now() - startedAt;

    if (height === lastHeight) {
      stableFrames += 1;
    } else {
      lastHeight = height;
      stableFrames = 0;
    }

    if ((elapsed > 120 && stableFrames >= 3) || elapsed > 500) {
      document.documentElement.classList.remove("is-settling-viewport");
      return;
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", showWhenViewportSettles, {
    once: true,
  });
} else {
  showWhenViewportSettles();
}
