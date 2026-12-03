import { expect, test } from '@playwright/test';
test('renders the GroundQ landing page', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'GroundQ' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: /Grounded knowledge\. Better questions\./,
    }),
  ).toBeVisible();
});

test('opens the sign-in route with consistent controls', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Continue with Google/ }),
  ).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(page.getByText(/VERIFIED ACADEMIC ACCESS/i)).toHaveCount(0);
  await expect(page.getByText(/Ollama Federation/i)).toHaveCount(0);
  await expect(page.getByText('RESEARCH PORTAL', { exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByText('PREVIEW STATE:', { exact: true })).toHaveCount(
    0,
  );
});

test('opens the consistent account creation and recovery routes', async ({
  page,
}) => {
  await page.goto('/sign-in');
  const signInCardBox = await page.locator('.portal-card').boundingBox();

  await page.goto('/sign-up');
  await expect(
    page.getByRole('heading', { name: 'Create your account' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Continue with Google/ }),
  ).toBeVisible();
  await expect(page.getByLabel('Full name')).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Create account/ }),
  ).toBeVisible();
  await expect(page.getByText(/INSTITUTIONAL PROTOCOL/i)).toHaveCount(0);
  await expect(page.getByText('RESEARCH PORTAL', { exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByText('PREVIEW STATE:', { exact: true })).toHaveCount(
    0,
  );

  const signUpCardBox = await page.locator('.portal-card').boundingBox();
  expect(signInCardBox?.width).toBe(signUpCardBox?.width);

  await page.goto('/password-recovery');
  await expect(
    page.getByRole('heading', { name: 'Reset your password' }),
  ).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Send reset link/ }),
  ).toBeVisible();
  await expect(page.getByText(/AUTH PROTOCOL/i)).toHaveCount(0);
  await expect(page.getByText('RESEARCH PORTAL', { exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByText('PREVIEW STATE:', { exact: true })).toHaveCount(
    0,
  );
});

test('redirects unauthenticated protected workspace routes cleanly to sign-in', async ({
  page,
}) => {
  await page.goto('/app');
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible();

  await page.goto('/projects/123e4567-e89b-12d3-a456-426614174000/questions');
  await expect(page).toHaveURL(/\/sign-in/);
});
