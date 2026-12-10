import { ChatPage } from '../pages/chat';
import { test, expect } from '../fixtures';

// The mock model (tests/api-mocking) answers "trigger choice form" with a
// reply ending in a [[choices:...]] line.
test.describe('Oxygen ChoiceForm', () => {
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
});
