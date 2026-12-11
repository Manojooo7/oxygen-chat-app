import { useScrollToBottom } from './use-scroll-to-bottom';
import type { UseChatHelpers } from '@ai-sdk/react';
import type { ChatMessage } from '@chat-template/core';

// Oxygen: hasSentMessage used to live here; it only fed the template's
// min-h-96 "scroll padding" on the newest answer, which is removed.
export function useMessages({
  status,
}: {
  status: UseChatHelpers<ChatMessage>['status'];
}) {
  return useScrollToBottom(status);
}
