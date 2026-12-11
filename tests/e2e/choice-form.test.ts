import { ChatPage } from '../pages/chat';
import { test, expect } from '../fixtures';

// The mock model (tests/api-mocking) answers "trigger choice form" with a
// reply ending in a [[choices:...]] line.
test.describe('Oxygen ChoiceForm', () => {
  test('shows a placeholder while streaming, then the usable form', async ({
    page,
  }) => {
    const chatPage = new ChatPage(page);
    await chatPage.createNewChat();
    await chatPage.sendUserMessage('Trigger slow choice form');

    const placeholder = page.getByTestId('choice-form-placeholder');
    await expect(placeholder).toBeVisible();
    await expect(page.getByTestId('choice-form')).toHaveCount(0);

    await chatPage.isGenerationComplete();
    await expect(placeholder).toHaveCount(0);
    const form = page.getByTestId('choice-form');
    await expect(form.getByLabel('P2+')).toBeEnabled();
  });

  test('renders the form, hides the raw line, sends the choice', async ({
    page,
  }) => {
    const chatPage = new ChatPage(page);
    await chatPage.createNewChat();
    await chatPage.sendUserMessage('Trigger choice form');
    await chatPage.isGenerationComplete();

    const form = page.getByTestId('choice-form');
    await expect(form).toBeVisible();
    await expect(form.getByText('Pick a demo')).toBeVisible();
    await expect(page.getByText('[[choices:')).toHaveCount(0);

    await form.getByLabel('P2+').check();
    await form.getByRole('button', { name: 'Start' }).click();

    const sent = await chatPage.getRecentUserMessage();
    expect(sent.content).toContain('Pick a demo P2+');
    await expect(form.getByRole('button', { name: 'Sent' })).toBeDisabled();
  });

  test('a failed send re-enables the form and keeps the selection (ISS-08)', async ({
    page,
  }) => {
    const chatPage = new ChatPage(page);
    await chatPage.createNewChat();
    await chatPage.sendUserMessage('Trigger choice form');
    await chatPage.isGenerationComplete();

    const form = page.getByTestId('choice-form');
    await form.getByLabel('P2+').check();

    // The form answer never reaches the server.
    await page.route('**/api/chat', (route) => route.abort('failed'));
    await form.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByTestId('response-interrupted')).toBeVisible({
      timeout: 30_000,
    });

    const start = form.getByRole('button', { name: 'Start' });
    await expect(start).toBeEnabled();
    await expect(form.getByLabel('P2+')).toBeChecked();

    // Resubmitting replaces the failed answer rather than adding a second one.
    await page.unroute('**/api/chat');
    await start.click();
    await chatPage.isGenerationComplete();
    await expect(page.getByTestId('message-user')).toHaveCount(2);
    await expect(page.getByTestId('response-interrupted')).toHaveCount(0);
  });

  test('agent unreachable for the answer: Retry banner, form unlocks, failed answer dropped (ISS-08)', async ({
    page,
  }) => {
    const chatPage = new ChatPage(page);
    await chatPage.createNewChat();
    await chatPage.sendUserMessage('Trigger choice form');
    await chatPage.isGenerationComplete();

    // The mock agent fails for P18-49 (stream and fallback): error-only reply.
    const form = page.getByTestId('choice-form');
    await form.getByLabel('P18-49').check();
    await form.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByTestId('response-interrupted')).toBeVisible({
      timeout: 60_000,
    });
    const start = form.getByRole('button', { name: 'Start' });
    await expect(start).toBeEnabled();
    await expect(form.getByLabel('P18-49')).toBeChecked();

    // Resend with P2+: it only succeeds if the failed P18-49 answer is gone
    // from the conversation (the mock would fail again otherwise).
    await form.getByLabel('P2+').check();
    await start.click();
    await chatPage.isGenerationComplete();
    await expect(page.getByTestId('response-interrupted')).toHaveCount(0);
    const users = page.getByTestId('message-user');
    await expect(users).toHaveCount(2);
    await expect(users.last()).toContainText('Pick a demo P2+');
    await expect(page.getByText('Pick a demo P18-49')).toHaveCount(0);
  });

  test('two forms on the page keep separate selections (ISS-22)', async ({
    page,
  }) => {
    const chatPage = new ChatPage(page);
    await chatPage.createNewChat();
    await chatPage.sendUserMessage('Trigger choice form');
    await chatPage.isGenerationComplete();
    await chatPage.sendUserMessage('Trigger choice form');
    await chatPage.isGenerationComplete();

    const forms = page.getByTestId('choice-form');
    await expect(forms).toHaveCount(2);
    await expect(forms.first().getByLabel('P18-49')).toBeChecked();

    // Both forms have a group "demo"; picking in the new one must not
    // clear the old one's selection.
    await forms.last().getByLabel('P2+').check();
    await expect(forms.last().getByLabel('P2+')).toBeChecked();
    await expect(forms.first().getByLabel('P18-49')).toBeChecked();
  });
});
