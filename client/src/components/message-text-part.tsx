import type { UseChatHelpers } from '@ai-sdk/react';
import type { ChatMessage } from '@chat-template/core';
import { Response } from './elements/response';
import { MessageContent } from './elements/message';
import { ChoiceForm, extractChoices, hasChoices } from './choice-form';
import { Skeleton } from './ui/skeleton';
import { joinMessagePartSegments } from './databricks-message-part-transformers';
import type { ChatPart } from '@/lib/tool-group-segments';
import { deleteTrailingMessages } from '@/lib/actions';
import { cn, sanitizeText } from '@/lib/utils';

// Oxygen (ISS-17): a text part in view mode, moved out of message.tsx
// unchanged. An assistant reply's [[choices: {...}]] line becomes a ChoiceForm.
export const MessageTextPart = ({
  message,
  parts,
  allMessages,
  isLoading,
  isReadonly,
  choiceRetry,
  setMessages,
  sendMessage,
}: {
  message: ChatMessage;
  parts: ChatPart[];
  allMessages: ChatMessage[];
  isLoading: boolean;
  isReadonly: boolean;
  choiceRetry: boolean;
  setMessages: UseChatHelpers<ChatMessage>['setMessages'];
  sendMessage: UseChatHelpers<ChatMessage>['sendMessage'];
}) => {
  const raw = joinMessagePartSegments(parts);
  const { text: shownText, spec: choiceSpec } =
    message.role === 'assistant'
      ? extractChoices(sanitizeText(raw))
      : { text: sanitizeText(raw), spec: null };
  const isLatest = allMessages[allMessages.length - 1]?.id === message.id;
  // Oxygen: while the reply with the form is still streaming, show a
  // placeholder instead of a form that can't be used yet.
  const formPending =
    message.role === 'assistant' && isLatest && isLoading && hasChoices(raw);

  const submitChoice = async (t: string) => {
    if (choiceRetry) {
      // Replace the failed answer (and any error reply) instead of adding
      // another, in the saved history too.
      const i = allMessages.findIndex((m) => m.id === message.id);
      const failed = allMessages[i + 1];
      if (failed) {
        await deleteTrailingMessages({ messageId: failed.id }).catch(() => {});
      }
      setMessages((m) => m.slice(0, i + 1));
    }
    sendMessage({ role: 'user' as const, parts: [{ type: 'text', text: t }] });
  };

  return (
    <div className="flex flex-col gap-3">
      <MessageContent
        data-testid="message-content"
        className={cn({
          'bg-secondary w-fit break-words rounded-2xl px-3 py-2 text-left text-base':
            message.role === 'user',
          'bg-transparent px-0 py-0 text-left text-base':
            message.role === 'assistant',
        })}
      >
        <Response>{shownText}</Response>
      </MessageContent>
      {formPending && (
        <div
          data-testid="choice-form-placeholder"
          className="flex max-w-md flex-col gap-3 rounded-xl border p-4"
          aria-busy="true"
          aria-label="Loading options"
        >
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-8 w-24" />
        </div>
      )}
      {choiceSpec && !formPending && (
        <ChoiceForm
          spec={choiceSpec}
          disabled={!(isLatest || choiceRetry) || isLoading || isReadonly}
          onSubmit={submitChoice}
        />
      )}
    </div>
  );
};
