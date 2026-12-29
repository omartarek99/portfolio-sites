// @vitest-environment node
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TextWithFiles } from '@/components/portal/TextWithFiles'

describe('files in messages', () => {
  it('link through the site, numbered in order, and never show the storage address', () => {
    const at = (name: string) => `https://abc123.public.blob.vercel-storage.com/enquiries/${name}`
    const html = renderToStaticMarkup(
      <TextWithFiles
        kind="message"
        id="m1"
        text={`Files:\n- ${at('plan-AbCdEfGhIjKlMnOpQrStUvWx.pdf')}\n- ${at('my%20logo.png')} <b>hi</b>`}
      />,
    )
    expect(html).toContain('href="/api/file/message/m1/0"')
    expect(html).toContain('href="/api/file/message/m1/1"')
    expect(html).toContain('>plan.pdf<')
    expect(html).toContain('>my logo.png<')
    expect(html).not.toContain('vercel-storage')
    expect(html).not.toContain('<b>')
  })
})
