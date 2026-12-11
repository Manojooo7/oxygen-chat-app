import {
  Tool,
  ToolHeader,
  ToolContent,
  ToolInput,
  ToolOutput,
  type ToolState,
} from './elements/tool';
import {
  McpTool,
  McpToolHeader,
  McpToolContent,
  McpToolInput,
  McpApprovalActions,
} from './elements/mcp-tool';
import { cn } from '@/lib/utils';
import type { ToolPart } from '@/lib/tool-group-segments';
import type { useApproval } from '@/hooks/use-approval';

// Oxygen (ISS-17): tool rendering, moved out of message.tsx unchanged.

// Oxygen: every function-call card starts collapsed (this app is Oxygen only)
const isOxygenTool = (_toolName: string, _input: unknown): boolean => true;

type ApprovalProps = {
  isLoading: boolean;
  submitApproval: ReturnType<typeof useApproval>['submitApproval'];
  isSubmitting: boolean;
  pendingApprovalId: string | null;
};

export const MessageToolGroup = ({
  tools,
  ...rest
}: ApprovalProps & { tools: ToolPart[] }) => {
  const isMultiple = tools.length > 1;
  return (
    <div
      className={cn('flex flex-col gap-2', {
        'rounded-md border border-border/60 bg-muted/20 p-2': isMultiple,
      })}
      data-testid={isMultiple ? 'tool-group' : undefined}
    >
      {tools.map((tool) => (
        <ToolPartRenderer key={tool.toolCallId} part={tool} {...rest} />
      ))}
    </div>
  );
};

// The output block shared by MCP and normal tool cards.
const ToolResult = ({
  output,
  errorText,
}: {
  output: unknown;
  errorText?: string;
}) => (
  <ToolOutput
    output={
      errorText ? (
        <div className="rounded border p-2 text-red-500">
          Error: {errorText}
        </div>
      ) : (
        <div className="whitespace-pre-wrap font-mono text-sm">
          {typeof output === 'string'
            ? output
            : JSON.stringify(output, null, 2)}
        </div>
      )
    }
    errorText={undefined}
  />
);

const ToolPartRenderer = ({
  part,
  isLoading,
  submitApproval,
  isSubmitting,
  pendingApprovalId,
}: ApprovalProps & { part: ToolPart }) => {
  const { toolCallId, input, state, errorText, output, toolName } = part;

  const isMcpApproval =
    part.callProviderMetadata?.databricks?.approvalRequestId != null;
  const mcpServerName =
    part.callProviderMetadata?.databricks?.mcpServerName?.toString();

  const approved: boolean | undefined =
    'approval' in part ? part.approval?.approved : undefined;

  const effectiveState: ToolState =
    part.providerExecuted && !isLoading && state === 'input-available'
      ? 'output-available'
      : state;

  if (isMcpApproval) {
    return (
      <McpTool defaultOpen={true}>
        <McpToolHeader
          serverName={mcpServerName}
          toolName={toolName}
          state={effectiveState}
          approved={approved}
        />
        <McpToolContent>
          <McpToolInput input={input} />
          {state === 'approval-requested' && (
            <McpApprovalActions
              onApprove={() =>
                submitApproval({ approvalRequestId: toolCallId, approve: true })
              }
              onDeny={() =>
                submitApproval({
                  approvalRequestId: toolCallId,
                  approve: false,
                })
              }
              isSubmitting={isSubmitting && pendingApprovalId === toolCallId}
            />
          )}
          {state === 'output-available' && output != null && (
            <ToolResult output={output} errorText={errorText} />
          )}
        </McpToolContent>
      </McpTool>
    );
  }

  return (
    <Tool
      key={isOxygenTool(toolName, input) ? 'oxygen' : 'std'}
      defaultOpen={!isOxygenTool(toolName, input)}
    >
      <ToolHeader
        type={toolName}
        state={effectiveState}
        toolCallId={toolCallId}
        live={isLoading}
      />
      <ToolContent>
        <ToolInput input={input} />
        {state === 'output-available' && (
          <ToolResult output={output} errorText={errorText} />
        )}
      </ToolContent>
    </Tool>
  );
};
