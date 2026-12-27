// The sun and moon button: overrides the system's light or dark for the page,
// its pictures and the browser's bar. Runs before the page is drawn, so a
// chosen theme doesn't flash. Without it the page follows the system.
const QUERY = /\(prefers-color-scheme: (\w+)\)/
const prefersDark = matchMedia('(prefers-color-scheme: dark)')
const systemTheme = () => (prefersDark.matches ? 'dark' : 'light')

// a browser that blocks storage only forgets the choice
let chosen
try {
  chosen = localStorage.getItem('theme')
} catch {}

function show() {
  // stylesheets, pictures and theme colours name their theme in `media`
  for (const el of document.querySelectorAll(
    '[media*="prefers-color-scheme"], [data-media]',
  )) {
    el.dataset.media ??= el.media
    el.media = el.dataset.media.replace(QUERY, (query, theme) => {
      if (!chosen) return query
      return theme === chosen ? '(min-width: 0)' : '(max-width: 0)'
    })
  }
  document.documentElement.style.colorScheme = chosen ?? ''
  const button = document.querySelector('.theme')
  if (!button) return
  const next = (chosen ?? systemTheme()) === 'dark' ? 'light' : 'dark'
  button.hidden = false
  button.value = next
  button.ariaLabel = button.title = `Use the ${next} theme`
}

show()
prefersDark.addEventListener('change', show)
document.addEventListener('DOMContentLoaded', () => {
  show()
  document.querySelector('.theme').onclick = ({ currentTarget }) => {
    // back to the system's own theme follows the system again
    chosen = currentTarget.value === systemTheme() ? null : currentTarget.value
    try {
      if (chosen) localStorage.setItem('theme', chosen)
      else localStorage.removeItem('theme')
    } catch {}
    show()
  }
})
