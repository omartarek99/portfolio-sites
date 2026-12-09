import { describe, expect, it } from 'vitest'
import { jsonLd } from '@/lib/json-ld'

describe('jsonLd', () => {
  it('never lets text close the script tag it sits in', () => {
    const out = jsonLd({ name: 'Vizo</script><script>alert(1)</script>', note: '<!-- x -->' })
    expect(out).not.toContain('<')
    // written as the six characters <, not as the character itself
    expect(out).toContain('\\u003c')
  })

  it('still reads back as exactly the data that went in', () => {
    const data = {
      '@type': 'ProfessionalService',
      name: 'Vizo</script>',
      languages: ['en', 'ar'],
      n: 3,
      nested: { a: '<b>' },
    }
    expect(JSON.parse(jsonLd(data))).toEqual(data)
  })

  it('leaves data without a "<" alone', () => {
    expect(jsonLd({ a: 1, b: 'plain' })).toBe('{"a":1,"b":"plain"}')
  })
})
