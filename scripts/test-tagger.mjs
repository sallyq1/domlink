import { tagSource } from '../packages/domlink/dist/index.js'
import path from 'node:path'

const code = `export default function App() {
  return (
    <div className="app">
      <h1>Hello</h1>
    </div>
  )
}
`

const result = tagSource({
  root: process.cwd(),
  filename: path.join(process.cwd(), 'playground/src/App.tsx'),
  code,
})

console.log(result ? result.code : 'NULL RESULT')
