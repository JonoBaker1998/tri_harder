import { marked } from 'marked'

// Content is written by the athlete's own Claude Code commands; escape raw HTML anyway.
const renderer = new marked.Renderer()
renderer.html = ({ text }) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;')

export default function Markdown({ text }: { text: string }) {
  return <div className="prose" dangerouslySetInnerHTML={{ __html: marked.parse(text, { renderer, async: false }) as string }} />
}
