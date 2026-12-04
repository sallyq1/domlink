const ITEMS = [
  {
    id: 1,
    title: 'Browser → IDE',
    body: 'Alt+Click a tagged element to open the exact file:line in your editor.',
  },
  {
    id: 2,
    title: 'IDE → Browser',
    body: 'Alt+Click or flash a line from Cursor/VS Code to highlight it here.',
  },
  {
    id: 3,
    title: 'Loops included',
    body: 'Every instance rendered from the same line flashes together.',
  },
]

export function ItemList() {
  return (
    <section className="grid">
      {ITEMS.map((item, index) => (
        <article key={item.id} className="item">
          <span className="item-index">0{index + 1}</span>
          <h2>{item.title}</h2>
          <p>{item.body}</p>
        </article>
      ))}
    </section>
  )
}
