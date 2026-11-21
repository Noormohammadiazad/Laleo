// SPDX-License-Identifier: GPL-3.0-only

const frame = document.getElementById('chat');
const toggle = document.getElementById('chat-toggle');

// The engine takes over a whole document, so it gets one of its own, loaded when someone first asks for it
toggle.addEventListener('click', () => {
  frame.src ||= new URL('./messenger.html', document.baseURI).href;
  frame.hidden = !frame.hidden;
  toggle.setAttribute('aria-expanded', String(!frame.hidden));
});
