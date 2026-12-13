/* global Behave */
'use strict';

// links
for (const a of [...document.querySelectorAll('[data-href]')]) {
  if (a.hasAttribute('href') === false) {
    a.href = chrome.runtime.getManifest().homepage_url + '#' + a.dataset.href;
  }
}

const toast = document.getElementById('toast');

const app = {
  id: 'com.add0n.node',
  tag: 'edge',
  multiple: false
};

app.locale = {
  name: 'Microsoft Edge',
  current: 'Open Link in Microsoft Edge',
  all: 'Open all Tabs in Microsoft Edge',
  call: 'Open all Tabs in Microsoft Edge (Current window)',
  example: 'example C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
};

app.runtime = {
  linux: {
    name: 'microsoft-edge'
  },
  windows: {
    prgfiles: [
      '%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe',
      '%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe',
      '%LOCALAPPDATA%\\Microsoft\\Edge\\Application\\msedge.exe'
    ],
    name: 'cmd',
    args: ['/s/c', 'start', 'microsoft-edge:"%url;"']
  },
  mac: {
    args: ['-a', 'Microsoft Edge']
  }
};
document.getElementById('path').placeholder = app.locale.example;
document.getElementById('l3').textContent = app.runtime.linux.name;
document.getElementById('l4').textContent = app.runtime.mac.args[1];
document.getElementById('l2').textContent = app.runtime.windows.prgfiles.join(' or ');

app.runtime = {
  mac: {
    args: ['-a', 'Microsoft Edge']
  },
  linux: {
    name: 'microsoft-edge'
  },
  windows: {
    name: 'cmd',
    args: ['/s/c', 'start', 'microsoft-edge:"%url;"'],
    prgfiles: [
      '%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe',
      '%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe',
      '%LOCALAPPDATA%\\Microsoft\\Edge\\Application\\msedge.exe'
    ]
  }
};

function restore() {
  // Use default value color = 'red' and likesColor = true.
  chrome.storage.local.get({
    'path': '',
    'enabled': false,
    'altKey': true,
    'shiftKey': true,
    'ctrlKey': false,
    'metaKey': false,
    'button': 0,
    'faqs': true,
    'closeme': false,
    'multiple': app.multiple,
    'hosts': [],
    'urls': [],
    'reverse': false,
    'topRedict': false,
    'user-script': ''
  }, prefs => {
    const {
      path, enabled, altKey, shiftKey, ctrlKey, metaKey, button, faqs, closeme,
      multiple, hosts, urls, reverse, topRedict
    } = prefs;
    document.getElementById('path').value = path;
    document.getElementById('enabled').checked = enabled;
    document.getElementById('altKey').checked = altKey;
    document.getElementById('shiftKey').checked = shiftKey;
    document.getElementById('ctrlKey').checked = ctrlKey;
    document.getElementById('metaKey').checked = metaKey;
    document.getElementById('button').selectedIndex = button;
    document.getElementById('faqs').checked = faqs;
    document.getElementById('closeme').checked = closeme;
    document.getElementById('multiple').checked = multiple;
    document.getElementById('hosts').value = hosts.join(', ');
    document.getElementById('urls').value = urls.join(', ');
    document.getElementById('reverse').checked = reverse;
    document.getElementById('topRedict').checked = topRedict;
    document.getElementById('user-script').value = prefs['user-script'];
  });
}
document.addEventListener('DOMContentLoaded', restore);

new Behave({textarea: document.getElementById('rules')});
new Behave({textarea: document.getElementById('hosts')});

function save() {
  const enabled = document.getElementById('enabled').checked;
  const button = document.getElementById('button').selectedIndex;
  const closeme = document.getElementById('closeme').checked;
  const multiple = document.getElementById('multiple').checked;
  const reverse = document.getElementById('reverse').checked;
  const topRedict = document.getElementById('topRedict').checked;

  const urls = document.getElementById('urls').value.split(/\s*,\s*/)
    .filter((h, i, l) => h && l.indexOf(h) === i);
  const hosts = document.getElementById('hosts').value.split(/\s*,\s*/)
    .map(s => s.replace('http://', '').replace('https://', '').split('/')[0].trim())
    .filter((h, i, l) => h && l.indexOf(h) === i);
  chrome.storage.local.set({
    enabled,
    button,
    closeme,
    multiple,
    hosts,
    urls,
    reverse,
    topRedict,
    'path': document.getElementById('path').value,
    'altKey': document.getElementById('altKey').checked,
    'shiftKey': document.getElementById('shiftKey').checked,
    'ctrlKey': document.getElementById('ctrlKey').checked,
    'metaKey': document.getElementById('metaKey').checked,
    'faqs': document.getElementById('faqs').checked,
    'user-script': document.getElementById('user-script').value
  }, () => {
    restore();
    toast.textContent = 'Options saved.';
    setTimeout(() => toast.textContent = '', 750);
  });
}
document.getElementById('save').addEventListener('click', save);
// support
document.getElementById('reset').addEventListener('click', e => {
  if (e.detail === 1) {
    window.setTimeout(() => toast.textContent = '', 750);
    toast.textContent = 'Double-click to reset!';
  }
  else {
    localStorage.clear();
    chrome.storage.local.clear(() => {
      chrome.runtime.reload();
      window.close();
    });
  }
});
// reset
document.getElementById('support').addEventListener('click', () => chrome.tabs.create({
  url: chrome.runtime.getManifest().homepage_url + '&rd=donate'
}));

// Shortcut capture: reflect the active tab OS hints and test the combination
const clientOS = (() => {
  if (/Mac/.test(navigator.userAgent)) {
    return 'mac';
  }
  if (/Windows/.test(navigator.userAgent)) {
    return 'windows';
  }
  return 'linux';
})();
document.body.dataset.client = clientOS;

{
  const area = document.getElementById('capture-area');
  const result = document.getElementById('capture-result');
  const BUTTONS = ['Left Click', 'Middle Click (wheel)', 'Right Click'];
  const META = clientOS === 'mac' ? '⌘ Cmd (Meta)' : clientOS === 'windows' ? 'Win ⊞ (Meta)' : 'Meta';
  // show the OS-native name of the Meta key in the combination selector
  const metaLabel = document.getElementById('metaKey').closest('label');
  metaLabel.firstChild.textContent = META + ' ';
  const MODIFIERS = [
    ['metaKey', META],
    ['ctrlKey', 'Ctrl'],
    ['altKey', 'Alt'],
    ['shiftKey', 'Shift']
  ];

  function warnings(e) {
    const msgs = [];
    if (clientOS === 'mac') {
      if (e.type === 'contextmenu') {
        msgs.push('⚠ Ctrl + Click on macOS is delivered by the browser as a right-click — it cannot be captured as a click combination. Use Alt instead.');
      }
      else if (e.ctrlKey) {
        msgs.push('⚠ On macOS the browser may deliver this Ctrl + Click as a right-click. Use Alt instead.');
      }
      if (e.metaKey) {
        msgs.push('⚠ Meta on macOS is the ⌘ Cmd key — Cmd + Click is intercepted by the browser (opens a new tab) and may never reach the page.');
      }
    }
    else if (clientOS === 'windows' && e.metaKey) {
      msgs.push('⚠ The Meta key on Windows is the Windows (⊞) key, which is usually intercepted by the operating system.');
    }
    else if (clientOS === 'linux' && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      msgs.push('⚠ On Linux desktops (GNOME, KDE, …) a plain Alt + Click is used to drag windows. Add another modifier such as Shift.');
    }
    if (e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
      msgs.push('⚠ Shift + Click alone also opens a new window in this browser.');
    }
    return msgs;
  }

  function describe(e) {
    const btn = BUTTONS[e.button] || 'Button ' + e.button;
    const mods = MODIFIERS.filter(([key]) => e[key]).map(([, label]) => label);
    return btn + (mods.length ? ' + ' + mods.join(' + ') : ' (no modifiers)');
  }

  function onDown(e) {
    e.preventDefault();
    const received = describe(e);
    const enabled = document.getElementById('enabled').checked;
    const configButton = Number(document.getElementById('button').value);
    const configMods = {
      altKey: document.getElementById('altKey').checked,
      ctrlKey: document.getElementById('ctrlKey').checked,
      metaKey: document.getElementById('metaKey').checked,
      shiftKey: document.getElementById('shiftKey').checked
    };
    const matches = enabled && e.button === configButton &&
      MODIFIERS.every(([key]) => configMods[key] === e[key]);

    area.dataset.captured = true;
    let html = '<div>Received: <code>' + received + '</code></div>';
    if (matches) {
      result.dataset.type = 'match';
      html += '<div>✓ This combination was received by the browser and matches the configured combination.</div>';
    }
    else {
      result.dataset.type = 'mismatch';
      html += '<div>' + (enabled ? 'This does not match the configured combination above. Click and hold the combo you intend to use.</div>' : 'The combination is not enabled. Check "Enabled" above.</div>');
    }
    const msgs = warnings(e);
    if (msgs.length) {
      html += msgs.map(m => '<div data-kind="warn">' + m + '</div>').join('');
    }
    result.innerHTML = html;
    if (msgs.length) {
      result.dataset.type = msgs.length === 1 ? 'warning' : 'mismatch';
    }
  }

  area.addEventListener('mousedown', onDown);
  area.addEventListener('contextmenu', onDown);
  area.addEventListener('click', e => e.preventDefault());
}
