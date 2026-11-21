# Examples

Small projects that use the published packages the way your own would. `npm run test:package` installs the packed packages into copies of them and tests them in a browser.

| Folder | What it shows |
| --- | --- |
| [`vanilla`](vanilla) | A messenger with its own name and colors, over the WebSocket adapter and its server |
| [`embed`](embed) | A messenger in a frame of another site, with the memory adapter. The site can use any framework, or none |

Until the packages are on npm, `npm run test:package` is the way to see them run. After that, each folder works on its own:

```sh
cd examples/vanilla
npm install
npm run server
```

In a second terminal, from the same folder:

```sh
npm run dev
```

In React, the frame is one element, and the page behind it is `embed/messenger.html`:

```jsx
export function Messenger({ isOpen }) {
  return <iframe src="/messenger.html" title="Chat" hidden={!isOpen} />;
}
```
