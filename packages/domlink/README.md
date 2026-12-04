# domlink

Click a DOM element to jump to the code, or click code to find it in the DOM, so you can easily see what you’re working on.

```bash
npm i -D @domlink/domlink
npx @domlink/domlink init
```

```ts
import domlink from '@domlink/domlink/vite'

export default defineConfig({
  plugins: [domlink()],
})
```

See the [root README](../../README.md) for full documentation.
