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
  await init();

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
    if (!text.trim()) return;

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
  copyBtn.addEventListener("click", async () => {
    if (!outputEl.value) return;

    await navigator.clipboard.writeText(outputEl.value);
    const original = copyBtn.textContent;
    copyBtn.textContent = "Copied!";
    setTimeout(() => {
      copyBtn.textContent = original;
    }, 1500);
  });

  // ── Emoji shortcode picker ────────────────────────────────────────────────
  // Tracks the index of the ':' that opened the current shortcode sequence.
  let shortcodeStart = -1;

  /**
   * Walk backward from the cursor. If we find ':word' with no whitespace in
   * between, return { start, fragment }. Otherwise return null.
   */
  function getShortcodeAtCursor() {
    const pos = inputEl.selectionStart;
    const text = inputEl.value;
    let i = pos - 1;
    while (i >= 0) {
      const ch = text[i];
      if (ch === ":") {
        const fragment = text.slice(i + 1, pos);
        // Require at least one word character; shortcodes are [A-Za-z0-9_]
        return /^\w+$/.test(fragment) ? { start: i, fragment } : null;
      }
      if (/\s/.test(ch)) return null;
      i--;
    }
    return null;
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
    pickerEl.innerHTML = "";
    matches.forEach(({ emoji, shortcode }, idx) => {
      const btn = document.createElement("button");
      btn.className = "emoji-option" + (idx === 0 ? " selected" : "");
      btn.role = "option";
      btn.dataset.emoji = emoji;
      btn.innerHTML =
        `<span class="emoji-glyph">${emoji}</span>` +
        `<span class="emoji-label">:${shortcode}:</span>`;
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
    shortcodeStart = -1;
  }

  function commitEmoji(emoji) {
    const pos = inputEl.selectionStart;
    const text = inputEl.value;
    inputEl.value = text.slice(0, shortcodeStart) + emoji + text.slice(pos);
    // setSelectionRange uses UTF-16 code-unit offsets, same as String.length
    const newPos = shortcodeStart + emoji.length;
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
  inputEl.addEventListener("input", () => {
    const match = getShortcodeAtCursor();
    if (match) {
      shortcodeStart = match.start;
      const results = JSON.parse(search_emojis_by_prefix(match.fragment));
      showPicker(results);
    } else {
      hidePicker();
    }
  });

  // Keyboard navigation inside the picker.
  inputEl.addEventListener("keydown", (e) => {
    if (pickerEl.hidden) return;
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
