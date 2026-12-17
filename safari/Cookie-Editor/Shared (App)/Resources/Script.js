/* eslint-disable no-unused-vars */
/**
 * Shows the window in the main app that serves to enable the extension.
 * @param {object} platform
 * @param {boolean} enabled
 * @param {boolean} useSettingsInsteadOfPreferences
 */
function show(platform, enabled, useSettingsInsteadOfPreferences) {
  document.body.classList.add(`platform-${platform}`);
  document.body.classList.remove('state-error');

  if (useSettingsInsteadOfPreferences) {
    document.getElementsByClassName('platform-mac state-on')[0].innerText =
      'Safari Cookie Cleaner is on. You can turn it off in the Extensions section of Safari Settings.';
    document.getElementsByClassName('platform-mac state-off')[0].innerText =
      'Safari Cookie Cleaner is off. You can turn it on in the Extensions section of Safari Settings.';
    document.getElementsByClassName('platform-mac state-unknown')[0].innerText =
      'Turn on Safari Cookie Cleaner in the Extensions section of Safari Settings.';
    document.getElementsByClassName(
      'platform-mac open-preferences'
    )[0].innerText = 'Quit and Open Safari Settings…';
  }

  if (typeof enabled === 'boolean') {
    document.body.classList.toggle('state-on', enabled);
    document.body.classList.toggle('state-off', !enabled);
  } else {
    document.body.classList.remove('state-on');
    document.body.classList.remove('state-off');
  }
}

function showError(message) {
  document.body.classList.add('state-error');
  document.querySelector('.state-error').textContent = message;
}

/**
 * Opens Safari's preference window.
 */
function openPreferences() {
  // eslint-disable-next-line no-undef
  webkit.messageHandlers.controller.postMessage('open-preferences');
}

document
  .querySelector('button.open-preferences')
  .addEventListener('click', openPreferences);
