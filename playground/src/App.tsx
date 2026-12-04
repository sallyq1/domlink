import { Logo } from './Logo'

export default function App() {
  return (
    <div className="shell">
      <header className="nav">
        <a className="nav-brand" href="/" aria-label="domlink home">
          <Logo className="nav-logo" />
          <span>domlink</span>
        </a>
        <nav className="nav-links" aria-label="Links">
          <a href="#setup">Setup</a>
          <a href="#usage">Usage</a>
          <a
            href="https://www.npmjs.com/package/@domlink/domlink"
            target="_blank"
            rel="noreferrer"
          >
            npm
          </a>
          <a
            href="https://github.com/sallyq1/domlink"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </nav>
      </header>

      <main className="main">
        <section className="hero">
          <div className="brand">
            <Logo className="brand-logo" title="domlink" />
            <p className="brand-name">domlink</p>
          </div>
          <h1 className="hero-title">See what you’re working on.</h1>
          <p className="lede">
            Click a DOM element to jump to the code, or click code to find it in
            the DOM, so you can easily tell what you’re looking at.
          </p>
          <div className="cta">
            <a className="button primary" href="#setup">
              Get started 
            </a>
            <a className="button secondary" href="#usage">
              How to use
            </a>
          </div>
        </section>

        <section className="panel" id="setup">
          <h2 className="panel-title">Setup</h2>
          <p className="panel-intro">
            Do this once in the project you want to connect.
          </p>

          <ol className="steps">
            <li>
              <strong>Install domlink</strong>
              <div className="step-body">
                <pre className="code-block">
                  <code>{`npm i -D @domlink/domlink
npx @domlink/domlink init`}</code>
                </pre>
                <p>
                  <code>init</code> detects your bundler, injects the Vite
                  plugin when possible, updates editor settings so multi-cursor
                  uses Ctrl/Cmd+Click, and installs the Cursor/VS Code companion
                  extension.
                </p>
              </div>
            </li>

            <li>
              <strong>Confirm the Vite plugin</strong>
              <div className="step-body">
                <p>
                  <code>domlink()</code> should run before framework plugins
                  like React:
                </p>
                <pre className="code-block">
                  <code>{`import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import domlink from '@domlink/domlink/vite'

export default defineConfig({
  plugins: [domlink(), react()],
})`}</code>
                </pre>
              </div>
            </li>

            <li>
              <strong>Reload your editor</strong>
              <div className="step-body">
                <p>
                  In Cursor or VS Code, open the command palette and run{' '}
                  <strong>Developer: Reload Window</strong>. That activates the
                  companion extension used for IDE → browser.
                </p>
              </div>
            </li>

            <li>
              <strong>Start your app</strong>
              <div className="step-body">
                <pre className="code-block">
                  <code>npm run dev</code>
                </pre>
                <p>
                  For this repo, use <code>npm run playground</code> and open
                  http://localhost:5173.
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section className="panel" id="usage">
          <h2 className="panel-title">Usage</h2>
          <p className="panel-intro">
            Browser and IDE use different shortcuts on purpose.
          </p>

          <div className="usage-grid">
            <article className="usage-card">
              <p className="usage-eyebrow">In the browser</p>
              <h3>Inspect and open source</h3>
              <ol className="steps compact">
                <li>
                  <strong>Hover to inspect</strong>
                  <p>
                    Hold <kbd>Alt</kbd> (Option on Mac) and move over the page.
                    The nearest tagged element gets an outline and a{' '}
                    <code>file:line</code> tooltip.
                  </p>
                </li>
                <li>
                  <strong>Click to open the file</strong>
                  <p>
                    Still holding <kbd>Alt</kbd>, click the element. Your editor
                    opens at that exact line.
                  </p>
                </li>
              </ol>
            </article>

            <article className="usage-card">
              <p className="usage-eyebrow">In the IDE</p>
              <h3>Find it in the DOM</h3>
              <ol className="steps compact">
                <li>
                  <strong>Install the companion extension</strong>
                  <p>
                    <code>npx @domlink/domlink init</code> installs it for Cursor/VS
                    Code. After install, reload the window once.
                  </p>
                </li>
                <li>
                  <strong>Press Alt+F on a source line</strong>
                  <p>
                    Put the cursor on the line you care about, then press{' '}
                    <kbd>Alt</kbd>+<kbd>F</kbd>. The open localhost tab scrolls
                    to that element in the DOM so you can see what you’re working on.
                  </p>
                </li>
                <li>
                  <strong>Optional CLI</strong>
                  <p>Same thing from a terminal:</p>
                  <pre className="code-block">
                    <code>npx @domlink/domlink flash src/App.tsx:12</code>
                  </pre>
                </li>
              </ol>
            </article>
          </div>
        </section>

   
      </main>
    </div>
  )
}
