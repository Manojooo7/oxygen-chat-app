import { PreviewMessage, AwaitingResponseMessage } from './message';
import {
  Component,
  type ErrorInfo,
  type ReactNode,
  memo,
  useEffect,
  useRef,
} from 'react';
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
    hasSentMessage,
  } = useMessages({
    status,
  });

  // Oxygen (ISS-11): a useDataStream() call was here (unused; it re-rendered
  // the list per data part). See components/data-stream-provider.tsx.

  // Oxygen: follow new output. Stay at the bottom unless the user scrolls up.
  const oxyStick = useRef(true);
  useEffect(() => {
    const box = messagesContainerRef.current;
    if (!box) return;
    let lastTop = box.scrollTop;
    let touchY = 0;
    const gap = () => box.scrollHeight - box.scrollTop - box.clientHeight;
    const onScroll = () => {
      if (gap() < 80) oxyStick.current = true;
      else if (box.scrollTop < lastTop - 2) oxyStick.current = false;
      lastTop = box.scrollTop;
    };
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) oxyStick.current = false;
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? 0;
      if (y > touchY + 6) oxyStick.current = false;
      touchY = y;
    };
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA)$/.test(el.tagName) || el.isContentEditable))
        return;
      if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home')
        oxyStick.current = false;
    };
    box.addEventListener('scroll', onScroll, { passive: true });
    box.addEventListener('wheel', onWheel, { passive: true });
    box.addEventListener('touchstart', onTouchStart, { passive: true });
    box.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('keydown', onKey);
    const content = box.firstElementChild;
    const ro = new ResizeObserver(() => {
      if (oxyStick.current) box.scrollTop = box.scrollHeight;
    });
    if (content) ro.observe(content);
    return () => {
      box.removeEventListener('scroll', onScroll);
      box.removeEventListener('wheel', onWheel);
      box.removeEventListener('touchstart', onTouchStart);
      box.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKey);
      ro.disconnect();
    };
  }, [messagesContainerRef]);

  // Oxygen: a new message from the user always jumps to the bottom and follows again
  useEffect(() => {
    if (status === 'submitted') {
      oxyStick.current = true;
      const box = messagesContainerRef.current;
      if (box) box.scrollTop = box.scrollHeight;
    }
  }, [status, messagesContainerRef]);

  useEffect(() => {
    if (status === 'submitted') {
      requestAnimationFrame(() => {
        const container = messagesContainerRef.current;
        if (container) {
          container.scrollTo({
            top: container.scrollHeight,
            behavior: 'smooth',
          });
        }
      });
    }
  }, [status, messagesContainerRef]);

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
                requiresScrollPadding={
                  hasSentMessage && index === messages.length - 1
                }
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
