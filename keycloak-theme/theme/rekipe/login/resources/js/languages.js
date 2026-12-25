// Use Keycloak's own links so switching language stays in the current flow.
document.addEventListener('DOMContentLoaded', () => {
  const select = document.querySelector('#login-select-toggle')
  const control = select?.closest('.pf-v5-c-form-control')
  if (!control || select.options.length !== 2) return

  const options = Array.from(select.options, (option) => ({
    url: new URL(option.value, document.baseURI),
    selected: option.selected,
  }))
  const languages = document.createElement('nav')
  languages.className = 'rekipe-languages'
  languages.setAttribute('aria-label', select.getAttribute('aria-label'))

  for (const [code, label] of [['fr', 'Français'], ['en', 'English']]) {
    const option = options.find(({ url }) => url.searchParams.get('kc_locale') === code)
    if (!option || option.url.origin !== location.origin) return

    const link = document.createElement('a')
    link.href = option.url.href
    link.hreflang = code
    link.lang = code
    link.title = label
    link.setAttribute('aria-label', label)
    link.textContent = code.toUpperCase()
    if (option.selected) link.setAttribute('aria-current', 'true')
    languages.append(link)
  }

  control.replaceWith(languages)
})
