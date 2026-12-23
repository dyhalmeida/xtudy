// Full Cycle playback blocker, for checking lesson links only. Pass this
// file's content as `initScript` to `navigate_page` when opening a lesson.
// Videos play in a cross-origin player iframe (player.mediadelivery.net) and
// start on their own, so the iframe is never given its address, whether a
// script sets it or markup carries it; media in the page itself is paused too.
(() => {
  const PLAYER = /(^|\.)mediadelivery\.net$/;
  const isPlayer = (value) => {
    try {
      return PLAYER.test(new URL(String(value), location.href).hostname);
    } catch (_) {
      return false;
    }
  };

  const src = Object.getOwnPropertyDescriptor(
    HTMLIFrameElement.prototype,
    "src",
  );
  Object.defineProperty(HTMLIFrameElement.prototype, "src", {
    ...src,
    set(value) {
      if (!isPlayer(value)) src.set.call(this, value);
    },
  });

  const setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (
      this instanceof HTMLIFrameElement &&
      String(name).toLowerCase() === "src" &&
      isPlayer(value)
    ) {
      return;
    }
    return setAttribute.call(this, name, value);
  };

  HTMLMediaElement.prototype.play = function () {
    this.pause();
    return Promise.resolve();
  };

  // Player iframes and autoplaying media that arrive as markup.
  const quiet = (node) => {
    if (!(node instanceof Element)) return;
    for (const frame of node.matches("iframe")
      ? [node]
      : node.querySelectorAll("iframe")) {
      if (isPlayer(frame.getAttribute("src"))) frame.removeAttribute("src");
    }
    for (const media of node.matches("video, audio")
      ? [node]
      : node.querySelectorAll("video, audio")) {
      media.autoplay = false;
      media.pause();
    }
  };
  new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach(quiet);
      if (record.type === "attributes") quiet(record.target);
    }
  }).observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["src", "autoplay"],
  });
})();
