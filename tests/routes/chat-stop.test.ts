import { generateUUID } from '@chat-template/core';
import { expect, test } from '../fixtures';

// Stop is per chat (ISS-10): stopping chat A must not touch the same user's
// chat B. The mock answers "slow answer" with ~3 s of chunks ending in "END".
test.describe('/api/chat/:id/stop', () => {
  test("Stop on chat A leaves the same user's chat B running", async ({
    adaContext,
  }) => {
    const send = (chatId: string) =>
      adaContext.request.post('/api/chat', {
        data: {
          id: chatId,
          message: {
            id: generateUUID(),
            role: 'user',
            parts: [{ type: 'text', text: 'slow answer please' }],
          },
          selectedChatModel: 'chat-model',
          selectedVisibilityType: 'private',
        },
      });

    const chatA = generateUUID();
    const chatB = generateUUID();
    const replyA = send(chatA);
    const replyB = send(chatB);

    // Both are streaming now; stop only A.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const stop = await adaContext.request.post(`/api/chat/${chatA}/stop`);
    expect(stop.status()).toBe(204);

    const [a, b] = await Promise.all([replyA, replyB]);
    const textA = await a.text();
    const textB = await b.text();

    expect(textA).toContain('word1');
    expect(textA).not.toContain('END'); // A was cut off
    expect(textB).toContain('END'); // B ran to the end
  });

  test("Another user cannot stop Ada's chat", async ({
    adaContext,
    babbageContext,
  }) => {
    const chatId = generateUUID();
    const reply = adaContext.request.post('/api/chat', {
      data: {
        id: chatId,
        message: {
          id: generateUUID(),
          role: 'user',
          parts: [{ type: 'text', text: 'slow answer please' }],
        },
        selectedChatModel: 'chat-model',
        selectedVisibilityType: 'private',
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 1000));
    const stop = await babbageContext.request.post(`/api/chat/${chatId}/stop`);
    expect(stop.status()).toBe(204); // always 204, but does nothing

    expect(await (await reply).text()).toContain('END');
  });
});
