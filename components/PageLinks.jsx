/** A site's pages as a list of links, with the current one marked. `pages` is its pages.json. */
export function PageLinks({ pages, current }) {
  return (
    <ul>
      {pages.map((p) => (
        <li key={p.key}>
          <a href={p.path} aria-current={p.key === current ? 'page' : undefined}>
            <span>{p.label}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
