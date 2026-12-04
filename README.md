# domlink

Click a DOM element in the browser to jump to that spot in your code or click a line in your editor to see where it lives in the DOM. A simple way to see what you’re working on.


**npm:** [`domlink`](https://www.npmjs.com/package/@domlink/domlink)

## Setup

```bash
npm i -D @domlink/domlink
npx @domlink/domlink init
```

`init` will:

1. Detect your bundler (Vite first; notes for Next.js / Nuxt / Webpack / plain HTML)
2. Inject the `domlink` Vite plugin when possible
3. Set `"editor.multiCursorModifier": "ctrlCmd"` so browser Alt+Click is free
4. Install the Cursor / VS Code companion extension (for IDE → browser)

Then:

1. Confirm the plugin runs **before** framework plugins (e.g. React)
2. Reload the editor window (`Developer: Reload Window`)
3. Start your app (`npm run dev`)

### Manual Vite setup

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import domlink from '@domlink/domlink/vite'

export default defineConfig({
  // domlink() must come before React so line numbers stay accurate
  plugins: [domlink(), react()],
})
```

## Usage

Browser and IDE use **different** shortcuts.

### In the browser

1. Hold **Alt** (Option on Mac) and hover. Tagged elements show an outline and a `file:line` tooltip.
2. **Alt+Click** an element. Your editor opens that file at that line.

### In the IDE (Cursor / VS Code)

1. Make sure the companion extension is installed (`npx @domlink/domlink init`, then reload the window)
2. Put the cursor on a source line
3. Press **Alt+F**. The open localhost tab scrolls to that element in the DOM.

Optional CLI:

```bash
npx @domlink/domlink flash src/App.tsx:12
```

## Other editors

These use the CLI instead of the companion extension.

**WebStorm / JetBrains** (External Tool):

- Program: `npx` (or `npx.cmd` on Windows)
- Arguments: `@domlink/domlink flash $FilePathRelativeToProjectRoot$:$LineNumber$`
- Bind to a free shortcut (e.g. Ctrl+Alt+F)

**Neovim**

```vim
nnoremap <A-f> :execute '!npx @domlink/domlink flash ' . expand('%:.') . ':' . line('.')<CR>
```

**Zed** (`.zed/tasks.json`):

```json
[
  {
    "label": "domlink flash",
    "command": "npx @domlink/domlink flash \"$ZED_RELATIVE_FILE:$ZED_ROW\""
  }
]
```

## CLI

```bash
npx @domlink/domlink init
npx @domlink/domlink flash <file:line> [--port 5173] [--host localhost]
npx @domlink/domlink help
```

## How it works (dev-only)

| Piece | Role |
| --- | --- |
| Source tagger | Injects `data-domlink="src/Button.tsx:12"` on JSX/HTML tags in development |
| Vite plugin | Runs the tagger and hooks the existing dev server |
| Middleware | `/__domlink/open`, `/__domlink/flash`, `/__domlink/events` (SSE). No extra ports. |
| Client script | Alt hover/click in the browser; listens for flash events |
| Companion extension | Alt+F in Cursor/VS Code; highlights the opened source line |

Nothing is injected when `NODE_ENV === 'production'` (or `DOMLINK=0`).

## Develop this repo

```bash
npm install
npm run build
npm run playground
```

Open http://localhost:5173.

```
packages/domlink           # npm package (CLI + plugin + client)
packages/domlink-vscode    # Cursor / VS Code companion
playground/                # sample app + landing page
```

## License

MIT
