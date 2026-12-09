// wasm-pack outputs the ES module to extension/js/wasm/ when built with:
//   wasm-pack build --target web --out-dir extension/js/wasm --no-typescript
//
// The default export (`init`) initialises the WASM binary.
// Named exports map 1-to-1 with the `#[wasm_bindgen]` functions in lib.rs.
import init, {
  convert_typoglycemia,
  convert_leet,
  mode_emoji,
  search_emojis_by_prefix,
} from "./wasm/typoglycemia_wasm_rust.js";

(async () => {
  // Initialise the WASM module.  The default export resolves once the binary
  // has been fetched, compiled, and instantiated.
  try {
    await init();
  } catch (err) {
    console.error("Failed to initialise WASM module:", err);
    document.body.textContent =
      "Typoglycemia failed to load. Try reloading the extension.";
    return;
  }

  // ── DOM references ────────────────────────────────────────────────────────
  const inputEl = /** @type {HTMLTextAreaElement} */ (
    document.getElementById("input")
  );
  const modeEl = /** @type {HTMLSelectElement}   */ (
    document.getElementById("mode")
  );
  const outputEl = /** @type {HTMLTextAreaElement} */ (
    document.getElementById("output")
  );
  const convertBtn = document.getElementById("convert");
  const copyBtn = document.getElementById("copy");
  const emojiEl = document.getElementById("mode-emoji");
  const pickerEl = document.getElementById("emoji-picker");

  // ── Emoji indicator ───────────────────────────────────────────────────────
  function refreshEmoji() {
    emojiEl.textContent = mode_emoji(modeEl.value);
  }

  modeEl.addEventListener("change", refreshEmoji);
  refreshEmoji(); // Set the initial emoji on load.

  // ── Convert button ────────────────────────────────────────────────────────
  convertBtn.addEventListener("click", () => {
    const text = inputEl.value;
    if (!text.trim()) {
      outputEl.value = "";
      return;
    }

    let result;
    switch (modeEl.value) {
      case "typoglycemia":
        result = convert_typoglycemia(text);
        break;
      case "leet1":
        result = convert_leet(text, 1);
        break;
      case "leet2":
        result = convert_leet(text, 2);
        break;
      case "leet3":
        result = convert_leet(text, 3);
        break;
      default:
        result = text;
    }

    outputEl.value = result;
  });

  // ── Copy button ───────────────────────────────────────────────────────────
  const copyLabel = copyBtn.textContent;
  let copyResetTimer;

  function flashCopyLabel(text) {
    copyBtn.textContent = text;
    clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => {
      copyBtn.textContent = copyLabel;
    }, 1500);
  }

  copyBtn.addEventListener("click", async () => {
    if (!outputEl.value) return;

    try {
      await navigator.clipboard.writeText(outputEl.value);
      flashCopyLabel("Copied!");
    } catch (err) {
      console.error("Clipboard write failed:", err);
      flashCopyLabel("Copy failed");
    }
  });

  // ── Emoji shortcode picker ────────────────────────────────────────────────
  // Shortcode characters: gemoji uses [a-z0-9_+-] (e.g. "+1", "t-rex").
  const SHORTCODE_FRAGMENT = /^[\w+-]+$/;

  /**
   * Walk backward from the cursor. If we find ':fragment' with no whitespace
   * in between, and the ':' is at the start of the text or follows
   * whitespace (Slack-style, so "12:30" or "Note:a" don't trigger), return
   * { start, end, fragment }. Otherwise return null.
   *
   * Only applies to a collapsed selection (a plain cursor).
   */
  function getShortcodeAtCursor() {
    const pos = inputEl.selectionStart;
    if (pos !== inputEl.selectionEnd) return null;
    const text = inputEl.value;
    let i = pos - 1;
    while (i >= 0) {
      const ch = text[i];
      if (ch === ":") {
        if (i > 0 && !/\s/.test(text[i - 1])) return null;
        const fragment = text.slice(i + 1, pos);
        return SHORTCODE_FRAGMENT.test(fragment)
          ? { start: i, end: pos, fragment: fragment.toLowerCase() }
          : null;
      }
      if (/\s/.test(ch)) return null;
      i--;
    }
    return null;
  }

  /** Show or hide the picker based on the text around the cursor. */
  function refreshPicker() {
    const match = getShortcodeAtCursor();
    if (!match) {
      hidePicker();
      return;
    }
    const results = JSON.parse(search_emojis_by_prefix(match.fragment));
    showPicker(results);
  }

  function positionPicker() {
    // offsetTop/Left are relative to .container (its nearest positioned ancestor)
    pickerEl.style.top = `${inputEl.offsetTop + inputEl.offsetHeight + 2}px`;
    pickerEl.style.left = `${inputEl.offsetLeft}px`;
    pickerEl.style.width = `${inputEl.offsetWidth}px`;
  }

  function showPicker(matches) {
    if (matches.length === 0) {
      hidePicker();
      return;
    }
    pickerEl.replaceChildren();
    matches.forEach(({ emoji, shortcode }, idx) => {
      const btn = document.createElement("button");
      btn.className = "emoji-option" + (idx === 0 ? " selected" : "");
      btn.role = "option";
      btn.dataset.emoji = emoji;
      const glyph = document.createElement("span");
      glyph.className = "emoji-glyph";
      glyph.textContent = emoji;
      const label = document.createElement("span");
      label.className = "emoji-label";
      label.textContent = `:${shortcode}:`;
      btn.append(glyph, label);
      // mousedown fires before the textarea loses focus, so we prevent default
      // to keep focus in the textarea, then do the insertion ourselves.
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        commitEmoji(emoji);
      });
      pickerEl.appendChild(btn);
    });
    positionPicker();
    pickerEl.hidden = false;
  }

  function hidePicker() {
    pickerEl.hidden = true;
  }

  function commitEmoji(emoji) {
    // Re-read the ':fragment' at the cursor now rather than trusting state
    // saved on the last keystroke: the cursor may have moved since then.
    const match = getShortcodeAtCursor();
    if (!match) {
      hidePicker();
      return;
    }
    const text = inputEl.value;
    inputEl.value = text.slice(0, match.start) + emoji + text.slice(match.end);
    // setSelectionRange uses UTF-16 code-unit offsets, same as String.length
    const newPos = match.start + emoji.length;
    inputEl.setSelectionRange(newPos, newPos);
    hidePicker();
    inputEl.focus();
  }

  function moveSelection(delta) {
    const items = [...pickerEl.querySelectorAll(".emoji-option")];
    const cur = items.findIndex((el) => el.classList.contains("selected"));
    items[cur]?.classList.remove("selected");
    const next = (cur + delta + items.length) % items.length;
    items[next].classList.add("selected");
    items[next].scrollIntoView({ block: "nearest" });
  }

  // Update the picker whenever the user types.
  inputEl.addEventListener("input", refreshPicker);

  // Re-check when the cursor moves without typing (arrow keys, Home/End,
  // clicks inside the textarea), so the picker never acts on a stale range.
  document.addEventListener("selectionchange", () => {
    if (!pickerEl.hidden && document.activeElement === inputEl) {
      refreshPicker();
    }
  });

  // Keyboard navigation inside the picker.
  inputEl.addEventListener("keydown", (e) => {
    if (pickerEl.hidden || e.isComposing) return;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        moveSelection(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        moveSelection(-1);
        break;
      case "Enter":
      case "Tab": {
        const sel = pickerEl.querySelector(".emoji-option.selected");
        if (sel) {
          e.preventDefault();
          commitEmoji(sel.dataset.emoji);
        }
        break;
      }
      case "Escape":
        e.preventDefault();
        hidePicker();
        break;
    }
  });

  // Close the picker when the user clicks outside it.
  document.addEventListener("click", (e) => {
    if (!pickerEl.contains(e.target) && e.target !== inputEl) {
      hidePicker();
    }
  });
})();
