'use strict';

if (typeof importScripts !== 'undefined') {
  importScripts('security.js');
}

const app = {
  id: 'com.add0n.node',
  multiple: false
};

app.locale = {
  name: 'Microsoft Edge',
  current: 'Open Link in Microsoft Edge',
  all: 'Open all Tabs in Microsoft Edge',
  call: 'Open all Tabs in Microsoft Edge (Current window)',
  options: 'Options',
  extract: 'Extract and Open Text Links in Microsoft Edge',
  example: 'example C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
};

app.runtime = {
  linux: {
    name: 'microsoft-edge'
  },
  windows: {
    // ordered by the default install location of the Stable channel on
    // 64-bit Windows; %LOCALAPPDATA% covers per-user installations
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

const os = {
  mac: navigator.userAgent.includes('Mac'),
  linux: navigator.userAgent.includes('Linux')
};

async function notify(title, text = 'E') {
  const [tab] = await chrome.tabs.query({
    currentWindow: true,
    active: true
  });
  chrome.action.setBadgeText({
    tabId: tab.id,
    text
  });
  chrome.action.setTitle({
    tabId: tab.id,
    title
  });
}

function error(response) {
  notify(`Cannot transfer link to the Edge Browser.
Please make sure the native client is installed and the Edge is accessible.


Details:
  -> Exit Code: ${response.code}
  -> Output: ${response.stdout || 'empty'}
  -> Error: ${response.stderr || 'empty'}`);
}

function response(res, success = () => {}) {
  // windows batch file returns 1
  if (res && (res.code !== 0 && (res.code !== 1 || res.stderr !== ''))) {
    error(res);
  }
  else if (!res) {
    chrome.tabs.query({
      url: chrome.runtime.getURL('/data/edge-helper/index.html')
    }, tabs => {
      if (tabs && tabs.length) {
        chrome.tabs.update(tabs[0].id, {
          active: true
        }, () => {
          chrome.windows.update(tabs[0].windowId, {
            focused: true
          });
        });
      }
      else {
        chrome.tabs.create({
          url: '/data/edge-helper/index.html'
        });
      }
    });
  }
  else {
    success();
  }
}

function exec(command, args, callback, properties = {}) {
  if (command) {
    chrome.runtime.sendNativeMessage(app.id, {
      cmd: 'exec',
      command,
      arguments: args,
      properties
    }, res => (callback || response)(res));
  }
  else {
    const msg = `Please set the Edge browser's executable path on the options page`;
    if (typeof alert !== 'undefined') {
      alert(msg);
    }
    notify(msg);
    chrome.runtime.openOptionsPage();
  }
}

function find(cb) {
  chrome.runtime.sendNativeMessage(app.id, {
    cmd: 'env'
  }, res => {
    if (res && res.env && (res.env.ProgramFiles || res.env['ProgramFiles(x86)'] || res.env.LOCALAPPDATA)) {
      const paths = app.runtime.windows.prgfiles.map(p => p
        .replace('%LOCALAPPDATA%', res.env.LOCALAPPDATA || '')
        .replace('%ProgramFiles(x86)%', res.env['ProgramFiles(x86)'] || '')
        .replace('%ProgramFiles%', res.env.ProgramFiles || ''));
      // one cmd.exe call verifies all candidates and echoes back the index
      // of the first existing path; spawning a missing executable directly
      // terminates the native host with an unhandled ENOENT, so the probe
      // goes through cmd's "if exist" instead. Only a verified path gets
      // persisted so that a wrong guess cannot poison the stored path.
      const script = paths.map((p, n) => `if exist "${p}" (echo ${n})`).join(' else ');
      exec('cmd', ['/s/c', script], r => {
        const index = parseInt(r && r.stdout, 10);
        if (paths[index]) {
          chrome.storage.local.set({path: paths[index]}, cb);
        }
        else {
          const msg = `Cannot find the Edge browser executable. Please set the path on the options page`;
          if (typeof alert !== 'undefined') {
            alert(msg);
          }
          notify(msg);
          chrome.runtime.openOptionsPage();
        }
      }, {windowsVerbatimArguments: true});
    }
    else {
      response(res);
    }
  });
}

const open = (urls, closeIDs = [], {allowFile = false, retried = false} = {}) => {
  urls = urls.map(url => sanitizeURL(url, {allowFile})).filter(url => url);
  if (urls.length === 0) {
    notify('No valid URL to transfer. Only http:, https:, ftp:' +
      (allowFile ? ', file:' : '') + ' URLs are supported');
    return;
  }
  chrome.storage.local.get({
    path: null,
    closeme: false
  }, prefs => {
    const close = () => {
      if (prefs.closeme && closeIDs.length) {
        chrome.tabs.remove(closeIDs);
      }
    };
    if (os.linux) {
      const path = prefs.path || app.runtime.linux.name;
      exec(path, urls, r => response(r, close));
    }
    else if (os.mac) {
      if (prefs.path) {
        const length = app.runtime.mac.args.length;
        app.runtime.mac.args[length - 1] = prefs.path;
      }
      const args = [...app.runtime.mac.args, ...urls];
      exec('open', args, r => response(r, close));
    }
    else {
      if (prefs.path) {
        const args = [...(app.runtime.windows.args2 || []), ...urls];
        exec(prefs.path, args, r => {
          // no response at all means the native host died while spawning the
          // executable (e.g. a stored path that no longer exists, like the
          // old built-in default); relocate the browser once instead of
          // reporting a failure
          if (!r && !retried) {
            find(() => open(urls, closeIDs, {allowFile, retried: true}));
          }
          else {
            response(r, close);
          }
        });
      }
      else if (urls.every(cmdSafe)) {
        // Firefox is not detaching the process on Windows
        const args = [...app.runtime.windows.args];
        args[1] = args[1].replace('start', navigator.userAgent.indexOf('Firefox') !== -1 ? 'start /WAIT' : 'start');
        args[2] = args[2].replace('%url;', urls.join(' '));

        const name = app.runtime.windows.name;
        exec(name, args, res => {
          if (res && res.code !== 0 && !retried) { // fallback to the old method
            find(() => open(urls, closeIDs, {allowFile, retried: true}));
          }
          else {
            response(res, close);
          }
        }, {windowsVerbatimArguments: true});
      }
      else {
        // %VAR% expansion in cmd.exe happens before quotes are processed;
        // these URLs must not pass through a cmd.exe command line. Locate
        // the browser executable and spawn it directly instead.
        find(() => open(urls, closeIDs, {allowFile, retried: true}));
      }
    }
  });
};

const delayOpen = (tabs, opts = {}) => chrome.storage.local.get({
  multiple: false
}, prefs => {
  if (prefs.multiple) {
    return open(tabs.map(t => t.url), tabs.map(t => t.id), opts);
  }
  const tab = tabs.shift();
  if (tab) {
    open([tab.url], [tab.id], opts);
    setTimeout(delayOpen, 300, tabs, opts);
  }
});

chrome.action.onClicked.addListener(() => chrome.tabs.query({
  active: true,
  currentWindow: true
}, tabs => open(tabs.map(t => t.url), tabs.map(t => t.id), {allowFile: true})));

chrome.runtime.onMessage.addListener((request, sender) => {
  if ((request || {}).cmd === 'open-in' && sender.tab && typeof request.url === 'string') {
    open([request.url], [sender.tab.id]);
    if (request.close === true) {
      chrome.tabs.remove(sender.tab.id);
    }
  }
});

// context menu
{
  const add = chrome.contextMenus.create;
  const once = () => {
    if (once.done) {
      return;
    }
    once.done = true;

    add({
      title: app.locale.extract,
      id: 'extract-open',
      contexts: ['selection'],
      documentUrlPatterns: ['*://*/*']
    }, () => chrome.runtime.lastError);
    add({
      title: app.locale.current,
      id: 'open-current',
      contexts: ['link'],
      documentUrlPatterns: ['*://*/*']
    });
    add({
      title: app.locale.all,
      id: 'open-all',
      contexts: ['action']
    }, () => chrome.runtime.lastError);
    add({
      title: app.locale.call,
      id: 'open-call',
      contexts: ['action']
    }, () => chrome.runtime.lastError);
    if (/Firefox/.test(navigator.userAgent)) {
      add({
        title: app.locale.options,
        id: 'open-options',
        contexts: ['action']
      }, () => chrome.runtime.lastError);
    }
  };
  chrome.runtime.onStartup.addListener(once);
  chrome.runtime.onInstalled.addListener(once);
}

chrome.contextMenus.onClicked.addListener(info => {
  if (info.menuItemId === 'open-options') {
    chrome.runtime.openOptionsPage();
  }
  else if (info.menuItemId === 'extract-open') {
    const urls = [];
    const re = /\b(https?|ftp|file):\/\/[-A-Z0-9+&@#/%?=~_|!:,.;]*[-A-Z0-9+&@#/%=~_|]/ig;
    info.selectionText.replace(re, a => urls.push(a));
    if (urls.length) {
      delayOpen(urls.map(url => ({url})), {allowFile: true});
    }
  }
  else if (info.menuItemId === 'open-current') {
    open([info.linkUrl || info.pageUrl], [], {allowFile: true});
  }
  else if (info.menuItemId === 'open-call' || info.menuItemId === 'open-all') {
    chrome.permissions.request({
      permissions: ['tabs']
    }, granted => {
      if (granted) {
        const options = {
          url: ['*://*/*']
        };
        if (info.menuItemId === 'open-call') {
          options.currentWindow = true;
        }
        chrome.tabs.query(options, tabs => delayOpen(tabs, {allowFile: true}));
      }
    });
  }
  else {
    console.warn('This command is not supported!', info);
  }
});

/* badge */
{
  const once = () => {
    if (once.done) {
      return;
    }
    once.done = true;
    chrome.action.setBadgeBackgroundColor({
      color: '#e30400'
    });
  };
  chrome.runtime.onInstalled.addListener(once);
  chrome.runtime.onStartup.addListener(once);
}

/* FAQs & Feedback */
{
  const {management, runtime: {onInstalled, setUninstallURL, getManifest}, storage, tabs} = chrome;
  if (navigator.webdriver !== true) {
    const {homepage_url: page, name, version} = getManifest();
    onInstalled.addListener(({reason, previousVersion}) => {
      management.getSelf(({installType}) => installType === 'normal' && storage.local.get({
        'faqs': true,
        'last-update': 0
      }, prefs => {
        if (reason === 'install' || (prefs.faqs && reason === 'update')) {
          const doUpdate = (Date.now() - prefs['last-update']) / 1000 / 60 / 60 / 24 > 45;
          if (doUpdate && previousVersion !== version) {
            tabs.query({active: true, lastFocusedWindow: true}, tbs => tabs.create({
              url: page + '&version=' + version + (previousVersion ? '&p=' + previousVersion : '') + '&type=' + reason,
              active: reason === 'install',
              ...(tbs && tbs.length && {index: tbs[0].index + 1})
            }));
            storage.local.set({'last-update': Date.now()});
          }
        }
      }));
    });
    setUninstallURL(page + '&rd=feedback&name=' + encodeURIComponent(name) + '&version=' + version);
  }
}
