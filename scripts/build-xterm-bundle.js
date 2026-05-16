#!/usr/bin/env node
// Reads xterm.js UMD builds from node_modules and generates a self-contained HTML string
// exported from components/terminal/xterm-bundle/xtermHtml.ts.
// Run: npm run bundle:xterm

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const nm = path.join(root, 'node_modules');

const xtermJs = fs.readFileSync(path.join(nm, '@xterm/xterm/lib/xterm.js'), 'utf8');
const fitJs = fs.readFileSync(path.join(nm, '@xterm/addon-fit/lib/addon-fit.js'), 'utf8');
const xtermCss = fs.readFileSync(path.join(nm, '@xterm/xterm/css/xterm.css'), 'utf8');

const initScript = `
(function () {
  'use strict';

  var THEMES = {
    dark: {
      background: '#1e1e1e', foreground: '#d4d4d4', cursor: '#d4d4d4',
      cursorAccent: '#1e1e1e', selectionBackground: 'rgba(255,255,255,0.25)',
      black: '#000000',   red: '#cd3131',     green: '#0dbc79',  yellow: '#e5e510',
      blue: '#2472c8',    magenta: '#bc3fbc', cyan: '#11a8cd',   white:  '#e5e5e5',
      brightBlack:   '#666666', brightRed:     '#f14c4c', brightGreen:   '#23d18b',
      brightYellow:  '#f5f543', brightBlue:    '#3b8eea', brightMagenta: '#d670d6',
      brightCyan:    '#29b8db', brightWhite:   '#e5e5e5',
    },
    light: {
      background: '#ffffff', foreground: '#333333', cursor: '#333333',
      cursorAccent: '#ffffff', selectionBackground: 'rgba(0,0,0,0.2)',
      black: '#000000', red: '#cd3131', green: '#14ce14', yellow: '#b5ba00',
      blue: '#0451a5',  magenta: '#bc05bc', cyan: '#0598bc', white: '#555555',
      brightBlack: '#666666', brightRed: '#cd3131', brightGreen: '#14ce14',
      brightYellow: '#b5ba00', brightBlue: '#0451a5', brightMagenta: '#bc05bc',
      brightCyan: '#0598bc', brightWhite: '#a5a5a5',
    },
    solarized: {
      background: '#002b36', foreground: '#839496', cursor: '#839496',
      cursorAccent: '#002b36', selectionBackground: 'rgba(255,255,255,0.2)',
      black: '#073642', red: '#dc322f', green: '#859900', yellow: '#b58900',
      blue: '#268bd2',  magenta: '#d33682', cyan: '#2aa198', white: '#eee8d5',
      brightBlack: '#002b36', brightRed: '#cb4b16', brightGreen: '#586e75',
      brightYellow: '#657b83', brightBlue: '#839496', brightMagenta: '#6c71c4',
      brightCyan: '#93a1a1', brightWhite: '#fdf6e3',
    },
    dracula: {
      background: '#282a36', foreground: '#f8f8f2', cursor: '#f8f8f2',
      cursorAccent: '#282a36', selectionBackground: 'rgba(255,255,255,0.25)',
      black: '#21222c', red: '#ff5555', green: '#50fa7b', yellow: '#f1fa8c',
      blue: '#bd93f9',  magenta: '#ff79c6', cyan: '#8be9fd', white: '#f8f8f2',
      brightBlack: '#6272a4', brightRed: '#ff6e6e', brightGreen: '#69ff94',
      brightYellow: '#ffffa5', brightBlue: '#d6acff', brightMagenta: '#ff92df',
      brightCyan: '#a4ffff', brightWhite: '#ffffff',
    },
  };

  var term = new Terminal({
    theme: THEMES.dark,
    fontFamily: 'Menlo, "Courier New", Courier, monospace',
    fontSize: 14,
    lineHeight: 1.2,
    cursorBlink: true,
    cursorStyle: 'block',
    allowTransparency: false,
    scrollback: 1000,
    tabStopWidth: 8,
    convertEol: false,
  });

  var FitAddonCtor = window.FitAddon && (window.FitAddon.FitAddon || window.FitAddon);
  var fitAddon = new FitAddonCtor();
  term.loadAddon(fitAddon);
  term.open(document.getElementById('terminal'));

  function rnPost(msg) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    }
  }

  function doFit() {
    fitAddon.fit();
    rnPost({ type: 'resize', cols: term.cols, rows: term.rows });
  }

  window.addEventListener('resize', doFit);
  setTimeout(doFit, 50);

  // User keystroke / clipboard paste → RN
  term.onData(function (data) {
    rnPost({ type: 'input', data: data });
  });

  // RN → WebView: called via injectJavaScript('window.rnMessage(...); true;')
  window.rnMessage = function (jsonStr) {
    var msg;
    try { msg = JSON.parse(jsonStr); } catch (e) { return; }
    if (msg.type === 'output') {
      // SSH output arrives as base64-encoded bytes so all byte values round-trip cleanly.
      if (msg.encoding === 'base64') {
        var bin = atob(msg.data);
        var buf = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        term.write(buf);
      } else {
        term.write(msg.data);
      }
    } else if (msg.type === 'clear') {
      term.clear();
    } else if (msg.type === 'focus') {
      term.focus();
    } else if (msg.type === 'resize') {
      doFit();
    } else if (msg.type === 'setFontSize') {
      term.options.fontSize = msg.size;
      doFit();
    } else if (msg.type === 'setTheme') {
      var t = THEMES[msg.name];
      if (t) {
        term.options.theme = t;
        document.body.style.background = t.background;
      }
    } else if (msg.type === 'setCursorStyle') {
      term.options.cursorStyle = msg.style;
    } else if (msg.type === 'setScrollback') {
      term.options.scrollback = msg.size;
    } else if (msg.type === 'applySettings') {
      // Batch-apply all settings at once on initial load
      if (msg.theme && THEMES[msg.theme]) {
        term.options.theme = THEMES[msg.theme];
        document.body.style.background = THEMES[msg.theme].background;
      }
      if (msg.fontSize)     term.options.fontSize     = msg.fontSize;
      if (msg.cursorStyle)  term.options.cursorStyle  = msg.cursorStyle;
      if (msg.scrollback)   term.options.scrollback   = msg.scrollback;
      doFit();
    }
  };

  // Signal ready after first render
  setTimeout(function () {
    rnPost({ type: 'ready', cols: term.cols, rows: term.rows });
  }, 150);
})();
`;

// Escape backticks and ${} so the string is safe inside a template literal
function escapeForTemplateLiteral(s) {
  return s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; background: #1e1e1e; overflow: hidden; }
    #terminal { width: 100%; height: 100%; }
    .xterm { height: 100% !important; }
    .xterm-viewport { overflow-y: hidden !important; }
    /* xterm.css */
    ${xtermCss}
  </style>
</head>
<body>
  <div id="terminal"></div>
  <script>${xtermJs}<\/script>
  <script>${fitJs}<\/script>
  <script>${initScript}<\/script>
</body>
</html>`;

const tsContent = `// Auto-generated by scripts/build-xterm-bundle.js
// Re-run \`npm run bundle:xterm\` after upgrading @xterm/xterm or @xterm/addon-fit.
export const xtermHtml = \`${escapeForTemplateLiteral(html)}\`;
`;

const outPath = path.join(root, 'components/terminal/xterm-bundle/xtermHtml.ts');
fs.writeFileSync(outPath, tsContent, 'utf8');
console.log(`Written ${(tsContent.length / 1024).toFixed(0)} KB → ${outPath}`);
