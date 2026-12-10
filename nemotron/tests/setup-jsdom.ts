import { JSDOM } from 'jsdom'

// jsdom globals must be assigned before @testing-library/react imports, because
// `screen` binds to the global `document` at import time. Cast to `any` to keep
// the node-typechecker happy against jsdom's untyped module and Window.
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' }) as any
globalThis.document = dom.window.document
globalThis.window = dom.window
globalThis.navigator = dom.window.navigator
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.HTMLInputElement = dom.window.HTMLInputElement
globalThis.HTMLFormElement = dom.window.HTMLFormElement
globalThis.requestAnimationFrame = ((cb: unknown) => setTimeout(cb as unknown as () => void, 0)) as any
globalThis.cancelAnimationFrame = ((id: unknown) => clearTimeout(id as unknown as number)) as any
globalThis.matchMedia = (() => ({
  matches: false,
  addListener: () => {},
  removeListener: () => {},
})) as any
