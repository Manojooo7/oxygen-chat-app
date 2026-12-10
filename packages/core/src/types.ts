import { z } from 'zod';
import type { LanguageModelUsage, UIMessage, UITools } from 'ai';

const messageMetadataSchema = z.object({
  createdAt: z.string(),
});

type MessageMetadata = z.infer<typeof messageMetadataSchema>;

export type CustomUIDataTypes = {
  error: string;
  usage: LanguageModelUsage;
  traceId: string | null;
  title: string;
};

export type ChatMessage = UIMessage<MessageMetadata, CustomUIDataTypes>;

// Still imported by core/utils.ts and client/lib/utils.ts; ChatMessage uses
// the SDK's default tool type.
export type ChatTools = UITools;

export interface Attachment {
  name: string;
  url: string;
  contentType: string;
}

export type { VisibilityType } from '@chat-template/utils';

export interface Feedback {
  messageId: string;
  feedbackType: 'thumbs_up' | 'thumbs_down';
  assessmentId: string | null;
}

export type FeedbackMap = Record<string, Feedback>;
