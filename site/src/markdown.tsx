/** Just enough Markdown for the privacy policy: headings, paragraphs, lists, quotes, bold, code, links. */
import { Fragment, type ReactNode } from 'react'

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|https:\/\/[^\s)]+[^\s).,])/).map((part, i) => {
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>
    if (part.startsWith('https://')) {
      return (
        <a key={i} href={part}>
          {part}
        </a>
      )
    }
    return <Fragment key={i}>{part}</Fragment>
  })
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.replace(/\r\n/g, '\n').trim().split(/\n{2,}/)
  return (
    <>
      {blocks.map((block, i) => {
        if (block.startsWith('# ')) return <h1 key={i}>{inline(block.slice(2))}</h1>
        if (block.startsWith('## ')) return <h2 key={i}>{inline(block.slice(3))}</h2>
        if (block.startsWith('> ')) {
          return (
            <blockquote key={i}>
              <p>{inline(block.replace(/^> ?/gm, '').replace(/\n/g, ' '))}</p>
            </blockquote>
          )
        }
        if (block.startsWith('- ')) {
          const items = block.slice(2).split(/\n- /)
          return (
            <ul key={i}>
              {items.map((item) => (
                <li key={item}>{inline(item.replace(/\s*\n\s*/g, ' '))}</li>
              ))}
            </ul>
          )
        }
        return <p key={i}>{inline(block.replace(/\n/g, ' '))}</p>
      })}
    </>
  )
}
