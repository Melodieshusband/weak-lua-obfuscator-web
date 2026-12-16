import { Obfuscator } from '../../obfuscator.js';
import { WEAK_VERSION } from '../../codegen_base.js';

(function () {
  "use strict";

  var MAX_SOURCE_BYTES = 512 * 1024;
  var TARGETS_MAP = {
    luau: "Luau",
    roblox: "Roblox Luau",
    luajit: "LuaJIT 2.0 / 2.1",
    lua51: "Lua 5.1",
    lua52: "Lua 5.2",
    lua53: "Lua 5.3",
    lua54: "Lua 5.4",
    lua55: "Lua 5.5",
    fivem: "FiveM / RedM",
    glua: "Garry's Mod (GLua)"
  };

  var header = document.getElementById("header");
  var nav = document.getElementById("nav");
  var navToggle = document.getElementById("navToggle");

  function onScroll() {
    header.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (navToggle) {
    navToggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        nav.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  document.querySelectorAll(".code-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      var name = tab.getAttribute("data-tab");
      document.querySelectorAll(".code-tab").forEach(function (other) {
        var active = other === tab;
        other.classList.toggle("is-active", active);
        other.setAttribute("aria-selected", active ? "true" : "false");
      });
      document.querySelectorAll(".code-pane").forEach(function (pane) {
        pane.classList.toggle("is-active", pane.getAttribute("data-pane") === name);
      });
    });
  });

  var revealTargets = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -60px 0px", threshold: 0.08 }
    );
    revealTargets.forEach(function (el) {
      observer.observe(el);
    });
  } else {
    revealTargets.forEach(function (el) {
      el.classList.add("is-visible");
    });
  }

  var yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  document.querySelectorAll("[data-version]").forEach(function (el) {
    el.textContent = "v" + WEAK_VERSION;
  });

  var sample = [
    'local function greet(name)',
    '    print("Hello, " .. name)',
    "end",
    "",
    "local total = 0",
    "for i = 1, 5 do",
    "    total = total + i",
    '    greet("world " .. i)',
    "end",
    "",
    'print("total", total)'
  ].join("\n");

  var STORAGE_KEY = "weak.playground.source";
  var NAME_KEY = "weak.playground.name";
  var DRAFT_LIMIT = 120000;
  var MAX_FILE_BYTES = 512 * 1024;

  var form = document.getElementById("obfuscateForm");
  var sourceInput = document.getElementById("source");
  var highlight = document.getElementById("highlight");
  var highlightCode = document.getElementById("highlightCode");
  var editorWrap = document.getElementById("editorWrap");
  var fileInput = document.getElementById("fileInput");
  var uploadBtn = document.getElementById("uploadFile");
  var fileNameEl = document.getElementById("fileName");
  var targetSelect = document.getElementById("target");
  var modeSelect = document.getElementById("mode");
  var cffSelect = document.getElementById("cff");
  var antiSelect = document.getElementById("antiTamper");
  var hideVmSource = document.getElementById("hideVmSource");
  var noHmac = document.getElementById("noHmac");
  var hideVmWarning = document.getElementById("hideVmWarning");
  var runBtn = document.getElementById("runBtn");
  var outputPre = document.getElementById("outputPre");
  var outputCode = document.getElementById("outputCode");
  var emptyState = document.getElementById("emptyState");
  var errorBar = document.getElementById("errorBar");
  var outputMeta = document.getElementById("outputMeta");
  var outputMode = document.getElementById("outputMode");
  var metaTarget = document.getElementById("metaTarget");
  var metaMode = document.getElementById("metaMode");
  var metaSize = document.getElementById("metaSize");
  var metaTime = document.getElementById("metaTime");
  var copyBtn = document.getElementById("copyOutput");
  var downloadBtn = document.getElementById("downloadOutput");
  var loadSampleBtn = document.getElementById("loadSample");
  var clearBtn = document.getElementById("clearSource");

  var hideVmModal = document.getElementById("hideVmModal");
  var hideVmAgree = document.getElementById("hideVmAgree");
  var hideVmConfirm = document.getElementById("hideVmConfirm");
  var hideVmCancel = document.getElementById("hideVmCancel");

  var currentOutput = "";
  var currentFileName = "script.lua";
  var draftTimer = null;

  var pairs = {
    "(": ")",
    "[": "]",
    "{": "}",
    '"': '"',
    "'": "'",
    "`": "`"
  };

  var LUA_KEYWORDS = new Set(
    "and break continue do else elseif end export false for function goto if in local nil not or repeat return then true until while".split(" ")
  );

  var TOKEN_RE = /--\[(=*)\[[\s\S]*?\]\1\]|--[^\n]*|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`|\[(=*)\[[\s\S]*?\]\2\]|0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_]\w*|\s+|[^\sA-Za-z0-9_]/g;

  function escapeHtml(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function highlightLua(code) {
    if (code.length > DRAFT_LIMIT) {
      return escapeHtml(code);
    }
    var html = "";
    var lastIndex = 0;
    var match;
    TOKEN_RE.lastIndex = 0;
    while ((match = TOKEN_RE.exec(code)) !== null) {
      if (match.index > lastIndex) {
        html += escapeHtml(code.slice(lastIndex, match.index));
      }
      var token = match[0];
      var cls = "";
      if (token.indexOf("--") === 0) {
        cls = "tok-com";
      } else if (token.charAt(0) === '"' || token.charAt(0) === "'" || token.charAt(0) === "`") {
        cls = "tok-str";
      } else if (token.charAt(0) === "[" && /^\[=*\[/.test(token)) {
        cls = "tok-str";
      } else if (/^0[xX]/.test(token) || /^[0-9]/.test(token)) {
        cls = "tok-num";
      } else if (/^[A-Za-z_]/.test(token)) {
        if (LUA_KEYWORDS.has(token)) {
          cls = "tok-kw";
        } else if (/^[ \t]*\(/.test(code.slice(TOKEN_RE.lastIndex))) {
          cls = "tok-fn";
        }
      }
      html += cls ? '<span class="' + cls + '">' + escapeHtml(token) + "</span>" : escapeHtml(token);
      lastIndex = TOKEN_RE.lastIndex;
    }
    html += escapeHtml(code.slice(lastIndex));
    return html;
  }

  function renderHighlight() {
    if (!highlightCode || !sourceInput) {
      return;
    }
    highlightCode.innerHTML = highlightLua(sourceInput.value) + "\n";
    syncScroll();
  }

  var highlightPending = false;
  function scheduleHighlight() {
    if (highlightPending) {
      return;
    }
    highlightPending = true;
    window.requestAnimationFrame(function () {
      highlightPending = false;
      renderHighlight();
    });
  }

  function syncScroll() {
    if (!highlight) {
      return;
    }
    highlight.scrollTop = sourceInput.scrollTop;
    highlight.scrollLeft = sourceInput.scrollLeft;
  }

  function persistDraft() {
    window.clearTimeout(draftTimer);
    try {
      window.localStorage.setItem(STORAGE_KEY, sourceInput.value);
    } catch (err) {}
  }

  function saveDraft() {
    window.clearTimeout(draftTimer);
    draftTimer = window.setTimeout(persistDraft, 400);
  }

  window.addEventListener("beforeunload", persistDraft);

  function setFileName(name) {
    currentFileName = name || "script.lua";
    try {
      if (name) {
        window.localStorage.setItem(NAME_KEY, name);
      } else {
        window.localStorage.removeItem(NAME_KEY);
      }
    } catch (err) {}
    if (!fileNameEl) {
      return;
    }
    if (name) {
      fileNameEl.textContent = name;
      fileNameEl.hidden = false;
    } else {
      fileNameEl.textContent = "";
      fileNameEl.hidden = true;
    }
  }

  function replaceSelection(text, selStart, selEnd) {
    sourceInput.focus();
    var start = sourceInput.selectionStart;
    var end = sourceInput.selectionEnd;
    var inserted = false;
    try {
      inserted = document.execCommand("insertText", false, text);
    } catch (err) {
      inserted = false;
    }
    if (!inserted) {
      sourceInput.setRangeText(text, start, end, "end");
    }
    if (typeof selStart === "number") {
      sourceInput.setSelectionRange(start + selStart, start + (typeof selEnd === "number" ? selEnd : selStart));
    }
    scheduleHighlight();
    saveDraft();
  }

  function deleteRange(start, end) {
    sourceInput.setSelectionRange(start, end);
    var deleted = false;
    try {
      deleted = document.execCommand("delete");
    } catch (err) {
      deleted = false;
    }
    if (!deleted) {
      sourceInput.setRangeText("", start, end, "end");
    }
    sourceInput.setSelectionRange(start, start);
    scheduleHighlight();
    saveDraft();
  }

  function indentLines(outdent) {
    var value = sourceInput.value;
    var start = sourceInput.selectionStart;
    var end = sourceInput.selectionEnd;
    var blockStart = value.lastIndexOf("\n", start - 1) + 1;
    var blockEnd = value.indexOf("\n", end);
    if (blockEnd === -1) {
      blockEnd = value.length;
    }
    var block = value.slice(blockStart, blockEnd);
    var changed = block.split("\n").map(function (line) {
      if (outdent) {
        return line.replace(/^ {1,2}/, "");
      }
      return line.length ? "  " + line : line;
    }).join("\n");
    sourceInput.setSelectionRange(blockStart, blockEnd);
    replaceSelection(changed, 0, changed.length);
  }

  function outdentAtCaret() {
    var caret = sourceInput.selectionStart;
    var lineStart = sourceInput.value.lastIndexOf("\n", caret - 1) + 1;
    var match = sourceInput.value.slice(lineStart, caret).match(/ {1,2}$/);
    if (!match) {
      return;
    }
    deleteRange(caret - match[0].length, caret);
  }

  if (sourceInput) {
    sourceInput.addEventListener("input", function () {
      scheduleHighlight();
      saveDraft();
      resetOutput();
    });

    sourceInput.addEventListener("scroll", syncScroll, { passive: true });

    sourceInput.addEventListener("keydown", function (event) {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) {
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      var value = sourceInput.value;
      var start = sourceInput.selectionStart;
      var end = sourceInput.selectionEnd;
      var key = event.key;

      if (key === "Tab") {
        event.preventDefault();
        if (start !== end) {
          indentLines(event.shiftKey);
        } else if (event.shiftKey) {
          outdentAtCaret();
        } else {
          replaceSelection("  ");
        }
        return;
      }

      if (key === "Enter") {
        var lineStart = value.lastIndexOf("\n", start - 1) + 1;
        var line = value.slice(lineStart, start);
        var indent = (line.match(/^[ \t]*/) || [""])[0];
        var trimmed = line.replace(/[ \t]+$/, "");
        var opensBlock =
          /(\bthen|\bdo|\belse|\brepeat|\{|\(|\[)$/.test(trimmed) ||
          /^\s*(local\s+)?function\b/.test(trimmed);
        event.preventDefault();
        replaceSelection("\n" + indent + (opensBlock ? "  " : ""));
        return;
      }

      if (key === "Backspace" && start === end && start > 0) {
        var previous = value.charAt(start - 1);
        var upcoming = value.charAt(end);
        if (pairs[previous] === upcoming) {
          event.preventDefault();
          deleteRange(start - 1, end + 1);
          return;
        }
      }

      if (pairs[key]) {
        var close = pairs[key];
        var next = value.charAt(end);
        if (start !== end) {
          event.preventDefault();
          var selected = value.slice(start, end);
          replaceSelection(key + selected + close, 1, 1 + selected.length);
          return;
        }
        if (next === close) {
          event.preventDefault();
          sourceInput.setSelectionRange(end + 1, end + 1);
          return;
        }
        event.preventDefault();
        replaceSelection(key + close, 1, 1);
        return;
      }

      if ((key === ")" || key === "]" || key === "}") && value.charAt(end) === key) {
        event.preventDefault();
        sourceInput.setSelectionRange(end + 1, end + 1);
      }
    });

    sourceInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
  }

  try {
    var savedDraft = window.localStorage.getItem(STORAGE_KEY);
    var savedName = window.localStorage.getItem(NAME_KEY);
    sourceInput.value = savedDraft !== null ? savedDraft : sample;
    if (savedName) {
      setFileName(savedName);
    } else if (savedDraft === null) {
      setFileName("example.lua");
    }
  } catch (err) {
    sourceInput.value = sample;
    setFileName("example.lua");
  }
  renderHighlight();

  if (loadSampleBtn) {
    loadSampleBtn.addEventListener("click", function () {
      sourceInput.value = sample;
      setFileName("example.lua");
      renderHighlight();
      persistDraft();
      resetOutput();
      hideError();
      sourceInput.focus();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      sourceInput.value = "";
      setFileName("");
      renderHighlight();
      persistDraft();
      resetOutput();
      hideError();
      sourceInput.focus();
    });
  }

  if (uploadBtn && fileInput) {
    uploadBtn.addEventListener("click", function () {
      fileInput.click();
    });
    fileInput.addEventListener("change", function () {
      if (fileInput.files && fileInput.files[0]) {
        loadFile(fileInput.files[0]);
      }
      fileInput.value = "";
    });
  }

  function loadFile(file) {
    hideError();
    if (!file) {
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      showError("This file is larger than 512 KB. Use the command-line tool for bigger scripts.");
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      sourceInput.value = String(reader.result || "");
      setFileName(file.name);
      renderHighlight();
      persistDraft();
      resetOutput();
      hideError();
      sourceInput.focus();
    };
    reader.onerror = function () {
      showError("Could not read that file.");
    };
    reader.readAsText(file);
  }

  function isFileDrag(event) {
    var types = event.dataTransfer && event.dataTransfer.types;
    return !!types && Array.prototype.indexOf.call(types, "Files") !== -1;
  }

  if (form && editorWrap) {
    form.addEventListener("dragenter", function (event) {
      if (!isFileDrag(event)) {
        return;
      }
      event.preventDefault();
      editorWrap.classList.add("is-dragover");
    });
    form.addEventListener("dragover", function (event) {
      if (!isFileDrag(event)) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      editorWrap.classList.add("is-dragover");
    });
    form.addEventListener("dragleave", function (event) {
      if (!form.contains(event.relatedTarget)) {
        editorWrap.classList.remove("is-dragover");
      }
    });
    form.addEventListener("drop", function (event) {
      event.preventDefault();
      editorWrap.classList.remove("is-dragover");
      if (event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]) {
        loadFile(event.dataTransfer.files[0]);
      }
    });
  }

  function updateHideVmWarning() {
    if (hideVmWarning) {
      hideVmWarning.hidden = !hideVmSource.checked;
    }
  }

  var modalLastFocus = null;

  function openHideVmModal() {
    modalLastFocus = document.activeElement;
    hideVmAgree.checked = false;
    hideVmConfirm.disabled = true;
    hideVmModal.hidden = false;
    document.body.classList.add("modal-open");
    window.setTimeout(function () {
      hideVmCancel.focus();
    }, 0);
  }

  function closeHideVmModal() {
    hideVmModal.hidden = true;
    document.body.classList.remove("modal-open");
    if (modalLastFocus && modalLastFocus.focus) {
      modalLastFocus.focus();
    }
  }

  if (hideVmSource && hideVmModal) {
    hideVmSource.addEventListener("change", function () {
      if (hideVmSource.checked) {
        hideVmSource.checked = false;
        openHideVmModal();
      }
      updateHideVmWarning();
    });

    hideVmAgree.addEventListener("change", function () {
      hideVmConfirm.disabled = !hideVmAgree.checked;
    });

    hideVmConfirm.addEventListener("click", function () {
      if (!hideVmAgree.checked) {
        return;
      }
      hideVmSource.checked = true;
      updateHideVmWarning();
      closeHideVmModal();
    });

    hideVmCancel.addEventListener("click", closeHideVmModal);

    hideVmModal.addEventListener("click", function (event) {
      if (event.target === hideVmModal) {
        closeHideVmModal();
      }
    });

    hideVmModal.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeHideVmModal();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      var focusable = hideVmModal.querySelectorAll("input, button");
      var list = Array.prototype.filter.call(focusable, function (el) {
        return !el.disabled;
      });
      if (!list.length) {
        return;
      }
      var first = list[0];
      var last = list[list.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  function formatBytes(bytes) {
    if (bytes < 1024) {
      return bytes + " B";
    }
    if (bytes < 1024 * 1024) {
      return (bytes / 1024).toFixed(1) + " KB";
    }
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function showError(message) {
    errorBar.textContent = message;
    errorBar.hidden = false;
  }

  function hideError() {
    errorBar.hidden = true;
    errorBar.textContent = "";
  }

  function setBusy(busy) {
    runBtn.classList.toggle("is-busy", busy);
    runBtn.disabled = busy;
    runBtn.querySelector("span").textContent = busy ? "Obfuscating..." : "Obfuscate";
  }

  function resetOutput() {
    currentOutput = "";
    outputCode.textContent = "";
    outputPre.hidden = true;
    outputMeta.hidden = true;
    outputMode.hidden = true;
    emptyState.hidden = false;
    copyBtn.disabled = true;
    downloadBtn.disabled = true;
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      hideError();

      var source = sourceInput.value;
      if (!source.trim()) {
        showError("Paste, type or upload a Lua script before running the obfuscator.");
        sourceInput.focus();
        return;
      }

      var sourceBytes = new TextEncoder().encode(source).length;
      if (sourceBytes > MAX_SOURCE_BYTES) {
        showError("Source exceeds the 512 KB limit.");
        return;
      }

      setBusy(true);
      resetOutput();

      setTimeout(function () {
        var started = performance.now();
        try {
          var target = targetSelect.value;
          var mode = modeSelect.value;
          var obfuscator = new Obfuscator(source);
          var res = obfuscator.obfuscate({
            forceVm: mode === "vm",
            forceFold: mode === "fold",
            antiTamperLevel: antiSelect.value,
            hideVmSource: hideVmSource.checked,
            atVersion: "v3",
            atTarget: target,
            cffMode: cffSelect.value,
            noHmac: noHmac.checked
          });
          var output = res[0];
          var modeLabel = res[1];
          var elapsed = Math.round(((performance.now() - started) / 1000) * 100) / 100;
          var outBytes = new TextEncoder().encode(output).length;

          currentOutput = output;
          outputCode.textContent = output;
          outputPre.hidden = false;
          emptyState.hidden = true;
          outputMeta.hidden = false;
          outputMode.hidden = false;
          outputMode.textContent = modeLabel;
          metaTarget.textContent = TARGETS_MAP[target] || target;
          metaMode.textContent = modeSelect.options[modeSelect.selectedIndex].text;
          metaSize.textContent = formatBytes(outBytes);
          metaTime.textContent = elapsed + " s";
          copyBtn.disabled = false;
          downloadBtn.disabled = false;
        } catch (err) {
          var msg = (err && err.message) ? String(err.message) : "Obfuscation failed.";
          if (msg.trim() === "--vm Error") {
            msg = "This script could not be compiled to bytecode. Try Fold mode or check the syntax.";
          }
          showError(msg);
        } finally {
          setBusy(false);
        }
      }, 10);
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      if (!currentOutput) {
        return;
      }
      var done = function () {
        copyBtn.textContent = "Copied";
        setTimeout(function () {
          copyBtn.textContent = "Copy";
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(currentOutput).then(done).catch(function () {
          copyBtn.textContent = "Copy failed";
        });
      } else {
        var area = document.createElement("textarea");
        area.value = currentOutput;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        try {
          document.execCommand("copy");
          done();
        } catch (err) {
          copyBtn.textContent = "Copy failed";
        }
        document.body.removeChild(area);
      }
    });
  }

  if (downloadBtn) {
    downloadBtn.addEventListener("click", function () {
      if (!currentOutput) {
        return;
      }
      var base = currentFileName.replace(/\.[^.]+$/, "") || "script";
      var blob = new Blob([currentOutput], { type: "text/x-lua;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = base + "_obf.lua";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 2000);
    });
  }
})();
