import { expect, test } from './test'

// The account in Profile, on the account kept in memory
// (apps/web/src/app/fake-account.ts).
test.beforeEach(({ page }) =>
  page.addInitScript(() => localStorage.setItem('dev:fake-account', '')),
)

test('makes an account in Profile, signs out and in again', async ({ page }) => {
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Create account' }).click()
  const dialog = page.getByRole('dialog', { name: 'Create account' })
  await dialog.getByLabel('Your name').fill('Maija')
  await dialog.getByLabel('Email').fill('maija@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('long enough')
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Maija' })).toBeVisible()
  await expect(page.getByText('maija@example.com')).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: 'Create account' }).click()
  await dialog.getByLabel('Your name').fill('Maija')
  await dialog.getByLabel('Email').fill('maija@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('long enough')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('alert')).toContainText('already has an account')
  await expect(dialog.getByLabel('Email')).toBeFocused()

  // the other form keeps what was typed
  await dialog.getByRole('button', { name: 'Sign in' }).click()
  const signIn = page.getByRole('dialog', { name: 'Sign in' })
  await expect(signIn.getByLabel('Email')).toHaveValue('maija@example.com')
  await signIn.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
})

test('tells about a wrong password and the wait after too many', async ({
  page,
}) => {
  await page.goto('/profile?sign-in')
  const dialog = page.getByRole('dialog', { name: 'Sign in' })
  const password = dialog.getByLabel('Password', { exact: true })
  await dialog.getByLabel('Email').fill('maija@example.com')
  await password.fill('wrong')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('alert')).toHaveText(
    'That email and password don’t match. 4 tries left.',
  )
  await password.fill('locked')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('alert')).toHaveText(
    'Too many tries. You can try again in 15 minutes.',
  )
  await dialog.getByRole('button', { name: 'Show password' }).click()
  await expect(password).toHaveAttribute('type', 'text')
})

test('signing in for an import goes back to it', async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem('sign-in-return', '/progress'),
  )
  await page.goto('/profile?sign-in')
  const dialog = page.getByRole('dialog', { name: 'Sign in' })
  await dialog.getByLabel('Email').fill('maija@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('right')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/progress$/)
})

test('a mailed code replaces a forgotten password', async ({ page }) => {
  await page.goto('/profile?sign-in')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Forgot your password?' }).click()
  await dialog.getByLabel('Email').fill('maija@example.com')
  await page.keyboard.press('Enter')
  await expect(dialog).toContainText('If maija@example.com has an account')
  await dialog.getByLabel('Code').fill('000000')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('alert')).toHaveText('That code isn’t right.')
  await dialog.getByLabel('Code').fill('123456')
  await page.keyboard.press('Enter')
  await dialog.getByLabel('New password').fill('long enough')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
})

test('coming back from Google signs in, or says why not', async ({ page }) => {
  await page.goto('/profile?signed-in')
  await expect(page.getByText('ada@example.com')).toBeVisible()
  await expect(page).toHaveURL(/\/profile$/)
  await page.goto('/profile?sign-in=failed')
  const dialog = page.getByRole('dialog', { name: 'Sign in' })
  await expect(dialog.getByRole('alert')).toContainText('didn’t sign you in')
  await expect(
    dialog.getByRole('button', { name: 'Continue with Google' }),
  ).toBeVisible()
})

test('Google joins an account that has its email, with only the password', async ({
  page,
}) => {
  await page.goto('/profile?sign-in=link-google')
  const dialog = page.getByRole('dialog', { name: 'Connect Google' })
  await expect(dialog).toContainText('ada@example.com already has an account')
  await expect(dialog.getByRole('textbox')).toHaveCount(1)
  await dialog.getByLabel('Musical Sight password').fill('wrong')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('alert')).toContainText('4 tries left')
  await dialog.getByLabel('Musical Sight password').fill('right')
  await dialog.getByRole('button', { name: 'Connect Google' }).click()
  await expect(page.getByText('ada@example.com')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
})

test('deleting the account asks first and leaves the music here', async ({
  page,
}) => {
  await page.goto('/profile?signed-in')
  await page.getByRole('button', { name: 'Delete…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete your account?' })
  await expect(dialog).toContainText('ada@example.com')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await page.getByRole('button', { name: 'Delete…' }).click()
  await dialog.getByRole('button', { name: 'Delete account' }).click()
  await expect(page.getByRole('status')).toContainText(
    'Your account was deleted',
  )
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
})

test('a link opens the privacy page at deleting an account', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/settings/privacy#deleting-your-account')
  await expect(page.getByRole('heading', { name: 'Deleting your account' })).toBeInViewport()
  await expect(page.getByText('sign in and choose Profile › Delete account')).toBeInViewport()
})

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false })

  test('privacy.html holds the whole text', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 })
    await page.goto('/privacy.html#deleting-your-account')
    await expect(page.getByRole('heading', { name: 'Deleting your account' })).toBeInViewport()
    await expect(page.getByRole('heading', { name: 'Who else handles data' })).toBeAttached()
    await expect(page.getByRole('link', { name: '@' })).toHaveAttribute('href', /^mailto:/)
  })
})

test('the privacy page belongs to About', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/settings/privacy')
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible()
  await page.getByRole('link', { name: 'About', exact: true }).click()
  await page.getByRole('link', { name: /^Privacy/ }).click()
  await expect(page).toHaveURL(/\/settings\/privacy$/)
})
