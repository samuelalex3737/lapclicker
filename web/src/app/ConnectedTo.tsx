const PREFIX = 'Connected to '

/** "Connected to LAPTOP" with only the name on screen; screen readers still hear all of it. */
export function ConnectedTo({ text }: { text: string }) {
  return (
    <>
      <span className="sr-only">{PREFIX}</span>
      <span className="truncate">{text.startsWith(PREFIX) ? text.slice(PREFIX.length) : text}</span>
    </>
  )
}
