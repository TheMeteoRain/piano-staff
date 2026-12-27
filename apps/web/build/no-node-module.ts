// Stands in for node:module in the browser, where nothing calls it
export const createRequire = () => {
  throw new Error('No node:module in the browser')
}
