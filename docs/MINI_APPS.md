# Mini apps

A mini app is a web page of a bot that opens over a chat, in a sandboxed frame. The `miniApps` capability turns mini apps on. `MiniAppsPort.open` returns the address of the page, with whatever the page needs to know the user; the engine adds nothing to it.

## The bridge

The page and the app exchange JSON text with `postMessage`. Every message is an object with an `eventType` and, where the event has one, an `eventData`.

```js
function send(eventType, eventData) {
  window.parent.postMessage(JSON.stringify({ eventType, eventData }), '*');
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent) return;
  const { eventType, eventData } = JSON.parse(event.data);
  if (eventType === 'theme_changed') applyTheme(eventData.theme_params);
});

send('web_app_ready');
send('web_app_request_theme');
```

The names are those of Web A, so pages written for its bridge work. The library such a page loads often comes from the site of another messenger; Laleo neither includes nor loads one.

`packages/engine/src/types/webapp.ts` has the payload of every event.

### From the page

| Events | What happens |
| --- | --- |
| `web_app_ready`, `web_app_close`, `web_app_setup_closing_behavior` | The page has loaded; the page closes, or asks before it does |
| `web_app_request_theme`, `web_app_request_viewport`, `web_app_request_safe_area`, `web_app_request_content_safe_area` | Answered with `theme_changed`, `viewport_changed`, `safe_area_changed`, `content_safe_area_changed` |
| `web_app_setup_main_button`, `web_app_setup_secondary_button`, `web_app_setup_back_button`, `web_app_setup_settings_button` | Shows a button of the app; a press comes back as `main_button_pressed` and so on |
| `web_app_set_header_color`, `web_app_set_background_color`, `web_app_set_bottom_bar_color` | Colors around the page |
| `web_app_request_fullscreen`, `web_app_exit_fullscreen` | `fullscreen_changed` or `fullscreen_failed` |
| `web_app_open_popup` | A dialog, answered with `popup_closed` |
| `web_app_open_link` | Opens a site, as an article where the backend has one |
| `web_app_open_tg_link` | Opens a link of the backend; `path_full` follows `links.webPrefix` |
| `web_app_switch_inline_query` | Starts an inline query in a chat the user picks |
| `web_app_data_send` | Hands data to the bot with `MiniAppsPort.sendData` and closes the page; for pages opened from a keyboard button |
| `web_app_invoke_custom_method` | A request to the bot's own backend with `MiniAppsPort.invoke`, answered with `custom_method_invoked` |
| `web_app_request_write_access`, `web_app_request_phone` | Asks the user, then answers `write_access_requested` or `phone_requested` |
| `web_app_request_emoji_status_access`, `web_app_set_emoji_status` | Asks the user, then sets the status, with the `emojiStatus` capability |
| `web_app_request_file_download` | Asks the user and saves the file |
| `web_app_read_text_from_clipboard` | `clipboard_text_received`, for a page of the attachment menu after a click |
| `web_app_check_location`, `web_app_request_location`, `web_app_check_media_access`, `web_app_request_media_access` | The browser's location, camera and microphone, after the user agrees |
| `web_app_verify_age` | The result of an age check |

Storage on the device, biometrics, motion sensors, the home screen and the QR scanner are answered with the bridge's "unsupported" events. Two requests get no result yet, because the protocol has no port for them: `web_app_open_invoice`, for which a message with a `pay` button takes the place, and `web_app_send_prepared_message`.

### To the page

`viewport_changed`, `safe_area_changed`, `content_safe_area_changed`, `theme_changed` and `visibility_changed` also arrive on their own when something changes, and `reload_iframe` asks a page that announced `reload_supported` in `iframe_ready` to reload itself.

## Widgets

A widget is a small page inside a message, sent as HTML in the message itself. It runs in a sandbox of its own, without a frame and without network access, and reaches its bot only through `WidgetsPort`. See [the notes of the sandbox](../packages/engine/src/lib/widget-sandbox/NOTICE.md).
