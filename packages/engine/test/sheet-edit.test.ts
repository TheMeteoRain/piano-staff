import { describe, expect, it } from 'vitest'
import { eventBoxes, staffLinesAt } from '../src'

// Just enough of the DOM for the geometry: elements with a tag, classes,
// data-n, a box, and the selectors the functions use ("g.staff",
// "g.note, g.rest", ".notehead").
class Fake {
  parent?: Fake
  ownerDocument = { getElementById: (id: string) => this.find(id) }
  constructor(
    readonly tagName: string,
    readonly cls: string,
    readonly box: [number, number, number, number] = [0, 0, 0, 0],
    readonly attrs: Record<string, string> = {},
    readonly children: Fake[] = [],
  ) {
    for (const c of children) c.parent = this
  }
  get id() {
    return this.attrs.id ?? ''
  }
  getAttribute(name: string) {
    return this.attrs[name] ?? null
  }
  getBoundingClientRect() {
    const [left, top, width, height] = this.box
    return {
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
    }
  }
  private is(selector: string) {
    return selector.split(',').some((s) => {
      const [tag, cls] = s.trim().split('.')
      return (
        (!tag || tag === this.tagName) && this.cls.split(' ').includes(cls!)
      )
    })
  }
  private all(): Fake[] {
    return this.children.flatMap((c) => [c, ...c.all()])
  }
  find(id: string): Fake | null {
    if (this.parent) return this.parent.find(id)
    return [this, ...this.all()].find((e) => e.id === id) ?? null
  }
  querySelectorAll(selector: string) {
    return this.all().filter((e) => e.is(selector))
  }
  querySelector(selector: string) {
    return this.querySelectorAll(selector)[0] ?? null
  }
  closest(selector: string): Fake | null {
    return this.is(selector) ? this : (this.parent?.closest(selector) ?? null)
  }
}

const g = (
  cls: string,
  attrs: Record<string, string>,
  children: Fake[],
  box?: [number, number, number, number],
) => new Fake('g', cls, box, attrs, children)
// five lines a stroke of 1 thick, the top one at `top`, 10 apart
const lines = (top: number) =>
  [0, 1, 2, 3, 4].map(
    (i) => new Fake('path', '', [20, top + 10 * i - 0.5, 300, 1]),
  )
const head = (x: number, y: number) => new Fake('g', 'notehead', [x, y, 12, 10])

const root = new Fake('div', 'pages', [10, 50, 1000, 800], {}, [
  g('measure', { id: 'm1', 'data-n': '1' }, [
    g('staff', { 'data-n': '1' }, [
      ...lines(100),
      g('layer', { 'data-n': '1' }, [
        g('chord', {}, [
          g('note', { id: 'n1' }, [head(60, 125)]),
          g('note', { id: 'n2' }, [head(60, 115)]),
        ]),
        g('rest', { id: 'r1' }, [], [100, 110, 8, 20]),
        g('space', { id: 's1' }, []),
      ]),
    ]),
    g('staff', { 'data-n': '2' }, [
      ...lines(200),
      g('layer', { 'data-n': '5' }, [
        g('mRest', { id: 'r2' }, [], [150, 210, 20, 6]),
      ]),
    ]),
  ]),
]) as unknown as Element

describe('staffLinesAt', () => {
  it('gives each staff its top line, line spacing and ends', () => {
    expect(staffLinesAt(root, 'm1')).toEqual([
      { staff: 1, top: 50, space: 10, left: 10, right: 310 },
      { staff: 2, top: 150, space: 10, left: 10, right: 310 },
    ])
    expect(staffLinesAt(root, 'nope')).toEqual([])
  })
})

describe('eventBoxes', () => {
  it('boxes notes by their heads with staff and voice, leaving hidden rests out', () => {
    expect(eventBoxes(root, 'm1')).toEqual([
      { id: 'n1', staff: 1, voice: 1, x: 50, y: 75, w: 12, h: 10 },
      { id: 'n2', staff: 1, voice: 1, x: 50, y: 65, w: 12, h: 10 },
      { id: 'r1', staff: 1, voice: 1, x: 90, y: 60, w: 8, h: 20 },
      { id: 'r2', staff: 2, voice: 5, x: 140, y: 160, w: 20, h: 6 },
    ])
  })
})
