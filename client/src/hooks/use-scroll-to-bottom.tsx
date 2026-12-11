import { useCallback, useEffect, useRef, useState } from 'react';
import type { UseChatHelpers } from '@ai-sdk/react';
import type { ChatMessage } from '@chat-template/core';

// Oxygen (ISS-20): the chat's only scroll logic. Before, the template's hook
// (two copies, one never attached), Oxygen's follow code and two scroll-on-send
// effects all ran, so one send scrolled three times.
//
// - Follows new output while "stuck" to the bottom.
// - Scrolling up (wheel, touch, ArrowUp/PageUp/Home, or the scrollbar) unsticks.
// - Scrolling back near the bottom, sending a message or the ↓ button sticks.
// - isAtBottom drives the ↓ button.
export function useScrollToBottom(
  status: UseChatHelpers<ChatMessage>['status'],
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [isAtBottom, setIsAtBottom] = useState(true);

  useEffect(() => {
    const box = containerRef.current;
    if (!box) return;
    let lastTop = box.scrollTop;
    let touchY = 0;
    const gap = () => box.scrollHeight - box.scrollTop - box.clientHeight;
    const onScroll = () => {
      if (gap() < 80) stick.current = true;
      else if (box.scrollTop < lastTop - 2) stick.current = false;
      lastTop = box.scrollTop;
      setIsAtBottom(gap() < 100);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) stick.current = false;
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? 0;
      if (y > touchY + 6) stick.current = false;
      touchY = y;
    };
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA)$/.test(el.tagName) || el.isContentEditable))
        return;
      if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home')
        stick.current = false;
    };
    box.addEventListener('scroll', onScroll, { passive: true });
    box.addEventListener('wheel', onWheel, { passive: true });
    box.addEventListener('touchstart', onTouchStart, { passive: true });
    box.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('keydown', onKey);
    const content = box.firstElementChild;
    const ro = new ResizeObserver(() => {
      if (stick.current) box.scrollTop = box.scrollHeight;
      else setIsAtBottom(gap() < 100);
    });
    // The box itself shrinks too, e.g. when the input area grows.
    ro.observe(box);
    if (content) ro.observe(content);
    return () => {
      box.removeEventListener('scroll', onScroll);
      box.removeEventListener('wheel', onWheel);
      box.removeEventListener('touchstart', onTouchStart);
      box.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKey);
      ro.disconnect();
    };
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    stick.current = true;
    const box = containerRef.current;
    box?.scrollTo({ top: box.scrollHeight, behavior });
  }, []);

  // A new message from the user always jumps to the bottom and follows again.
  useEffect(() => {
    if (status === 'submitted') scrollToBottom('instant');
  }, [status, scrollToBottom]);

  return { containerRef, endRef, isAtBottom, scrollToBottom };
}
