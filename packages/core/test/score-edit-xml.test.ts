import { describe, expect, it } from 'vitest'
import { parseXml, serializeXml, textOf, child } from '../src/score-edit'

describe('parseXml', () => {
  it('reads elements, attributes, text and entities, skipping comments and the doctype', () => {
    const root = parseXml(`<?xml version="1.0"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD" "http://x/partwise.dtd">
<!-- made by hand -->
<a x="1 &amp; 2" y='&quot;q&quot;'>
  <b>Tom &amp; Jerry &#233;&#xE9;</b>
  <?pi skip?>
  <c/>
  <d><![CDATA[<raw>]]></d>
</a>`)
    expect(root.name).toBe('a')
    expect(root.attrs).toEqual({ x: '1 & 2', y: '"q"' })
    expect(root.children.map((c) => typeof c !== 'string' && c.name)).toEqual([
      'b',
      'c',
      'd',
    ])
    expect(textOf(root, 'b')).toBe('Tom & Jerry éé')
    expect(textOf(root, 'd')).toBe('<raw>')
  })

  it('keeps the spaces of an element that holds only text', () => {
    expect(child(parseXml('<a><w> </w></a>'), 'w')!.children).toEqual([' '])
  })

  it('rejects unbalanced tags', () => {
    expect(() => parseXml('<a><b></a>')).toThrowErrorMatchingInlineSnapshot(`[Error: Unexpected </a> at 6]`)
    expect(() => parseXml('<a>')).toThrowErrorMatchingInlineSnapshot(`[Error: <a> is not closed]`)
  })
})

describe('serializeXml', () => {
  it('writes indented XML that reads back the same', () => {
    const root = parseXml('<a k="&lt;&quot;"><b>x &lt; y</b><c/></a>')
    const text = serializeXml(root)
    expect(text).toBe('<a k="&lt;&quot;">\n  <b>x &lt; y</b>\n  <c/>\n</a>')
    expect(parseXml(text)).toEqual(root)
  })
})
