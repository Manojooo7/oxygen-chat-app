import { PreviewMessage, AwaitingResponseMessage } from './message';
import { Component, type ErrorInfo, type ReactNode, memo } from 'react';
import equal from 'fast-deep-equal';
import type { UseChatHelpers } from '@ai-sdk/react';
import { useMessages } from '@/hooks/use-messages';
import type { ChatMessage, FeedbackMap } from '@chat-template/core';
import { Conversation, ConversationContent } from './elements/conversation';
import { ArrowDownIcon } from 'lucide-react';

// Oxygen (ISS-04): one broken message shows a fallback instead of
// unmounting the whole chat.
// ponytail: stays on the fallback once tripped, even if later stream chunks
// would render; add a reset on message change if that matters.
class MessageErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Message failed to render', error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          data-testid="message-error"
          className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-muted-foreground text-sm"
        >
          This message couldn't be displayed.
        </div>
      );
    }
    return this.props.children;
  }
}

interface MessagesProps {
  status: UseChatHelpers<ChatMessage>['status'];
  messages: ChatMessage[];
  setMessages: UseChatHelpers<ChatMessage>['setMessages'];
  addToolApprovalResponse: UseChatHelpers<ChatMessage>['addToolApprovalResponse'];
  sendMessage: UseChatHelpers<ChatMessage>['sendMessage'];
  regenerate: UseChatHelpers<ChatMessage>['regenerate'];
  isReadonly: boolean;
  selectedModelId: string;
  feedback?: FeedbackMap;
  // The last request failed ("Response interrupted" is showing).
  sendFailed?: boolean;
}

function PureMessages({
  status,
  messages,
  setMessages,
  addToolApprovalResponse,
  sendMessage,
  regenerate,
  isReadonly,
  selectedModelId,
  feedback = {},
  sendFailed = false,
}: MessagesProps) {
  const {
    containerRef: messagesContainerRef,
    endRef: messagesEndRef,
    isAtBottom,
    scrollToBottom,
  } = useMessages({
    status,
  });

  // Oxygen (ISS-11): a useDataStream() call was here (unused; it re-rendered
  // the list per data part). See components/data-stream-provider.tsx.

  // Oxygen (ISS-20): follow-output and scroll-on-send now live only in
  // hooks/use-scroll-to-bottom.tsx (three copies used to run here).

  return (
    <div
      ref={messagesContainerRef}
      className="overscroll-behavior-contain -webkit-overflow-scrolling-touch flex-1 touch-pan-y overflow-y-scroll"
      style={{ overflowAnchor: 'none' }}
    >
      <Conversation className="mx-auto flex min-w-0 max-w-4xl flex-col gap-4 md:gap-6">
        <ConversationContent className="flex flex-col gap-4 px-4 py-4 md:gap-6">
          {messages.map((message, index) => (
            <MessageErrorBoundary key={message.id}>
              <PreviewMessage
                message={message}
                allMessages={messages}
                isLoading={
                  status === 'streaming' && messages.length - 1 === index
                }
                choiceRetry={
                  // The form sits right before the failed answer (which may
                  // be followed by an error-only reply).
                  sendFailed &&
                  index === messages.map((m) => m.role).lastIndexOf('user') - 1
                }
                setMessages={setMessages}
                addToolApprovalResponse={addToolApprovalResponse}
                sendMessage={sendMessage}
                regenerate={regenerate}
                isReadonly={isReadonly}
                initialFeedback={feedback[message.id]}
              />
            </MessageErrorBoundary>
          ))}

          {status === 'submitted' &&
            messages.length > 0 &&
            messages[messages.length - 1].role === 'user' &&
            selectedModelId !== 'chat-model-reasoning' && (
              <AwaitingResponseMessage />
            )}

          <div
            ref={messagesEndRef}
            className="min-h-[24px] min-w-[24px] shrink-0"
          />
        </ConversationContent>
      </Conversation>

      {!isAtBottom && (
        <button
          className="-translate-x-1/2 absolute bottom-52 left-1/2 z-10 rounded-full border bg-background p-2 shadow-lg transition-colors hover:bg-muted"
          onClick={() => scrollToBottom('smooth')}
          type="button"
          data-testid="scroll-to-bottom-button"
          aria-label="Scroll to bottom"
        >
          <ArrowDownIcon className="size-4" />
        </button>
      )}
    </div>
  );
}

export const Messages = memo(PureMessages, (prevProps, nextProps) => {
  // Always re-render during streaming to ensure incremental token display
  if (prevProps.status === 'streaming' || nextProps.status === 'streaming') {
    return false;
  }

  // Oxygen: e.g. Stop while waiting (submitted -> ready) changes no message;
  // without this the "Generating response" placeholder stays on screen.
  if (prevProps.status !== nextProps.status) return false;
  if (prevProps.selectedModelId !== nextProps.selectedModelId) return false;
  if (prevProps.sendFailed !== nextProps.sendFailed) return false;
  if (prevProps.messages.length !== nextProps.messages.length) return false;
  if (!equal(prevProps.messages, nextProps.messages)) return false;
  if (!equal(prevProps.feedback, nextProps.feedback)) return false;

  return true; // Props are equal, skip re-render
});
