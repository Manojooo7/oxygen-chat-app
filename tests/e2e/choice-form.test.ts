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
});
