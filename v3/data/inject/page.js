{
  let port;
  try {
    port = document.getElementById('hjT-iyy');
    port.remove();
  }
  catch (e) {
    port = document.createElement('span');
    port.id = 'hjT-iyy';
    document.documentElement.append(port);
  }
  const watch = evt => {
    // run user script and pass the click event to it
    const s = Object.assign(document.createElement('script'), {
      textContent: port.dataset.script,
      evt
    });
    try { // Firefox
      s.wrappedJSObject.evt = evt;
    }
    catch (e) {}
    document.documentElement.append(s);
    s.remove();
    const {block, close, url} = s.dataset;
    if (block === 'true' && url) {
      port.dispatchEvent(new CustomEvent('user-script', {
        detail: {
          url,
          close: close === 'true'
        }
      }));
    }
  };
  port.addEventListener('register', () => {
    const script = port.dataset.script;
    removeEventListener('click', watch, true);
    if (script) {
      addEventListener('click', watch, true);
    }
  });
}
