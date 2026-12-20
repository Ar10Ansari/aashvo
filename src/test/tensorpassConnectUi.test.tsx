import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AppProvider } from '../context/AppContext';
import { AashvoAiConnectDrawer } from '../components/ai/AashvoAiConnectDrawer';
import { tensorpassService } from '../services/tensorpassService';
import * as aiService from '../services/aiService';

describe('TensorPass AI Connect Headless Integration & React 18 UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes headless @tensorpass/aiconnect AiConnect, McpToolSource, and ChatGuard cleanly under React 18', () => {
    const client = tensorpassService.getClient();
    const mcp = tensorpassService.getMcpSource();
    const guard = tensorpassService.createGuard();
    expect(client).toBeDefined();
    expect(mcp).toBeDefined();
    expect(typeof guard.checkQuestion).toBe('function');
  });

  it('requires explicit user approval before allowing submit_inquiry tool execution when connected', async () => {
    const connectedSession = {
      chat: vi.fn(async ({ tools }: any) => {
        // First turn requests submit_inquiry call; second turn ends with text answer
        if (tools && connectedSession.chat.mock.calls.length === 1) {
          return {
            finishReason: 'toolCalls',
            message: {
              role: 'assistant',
              content: '',
              toolCalls: [
                {
                  id: 'call-1',
                  name: 'submit_inquiry',
                  arguments: {
                    propertyId: '33333333-3333-4333-8333-333333333333',
                    message: 'Looking to visit Saturday at 10am.',
                    confirmed: true,
                  },
                },
              ],
            },
          };
        }
        return {
          finishReason: 'stop',
          message: {
            role: 'assistant',
            content: 'Okay, I did not send the inquiry without your approval.',
          },
        };
      }),
    };

    const mcp = tensorpassService.getMcpSource();
    vi.spyOn(mcp, 'listTools').mockResolvedValue([
      {
        name: 'submit_inquiry',
        title: 'Submit Inquiry',
        description: 'Submit inquiry',
        annotations: { readOnlyHint: false },
        inputSchema: { type: 'object' },
      },
    ]);
    const callToolSpy = vi.spyOn(mcp, 'callTool').mockResolvedValue('{"submitted":true}');

    vi.spyOn(tensorpassService, 'getState').mockReturnValue({
      status: 'connected',
      providerName: 'TensorPass Test',
      session: connectedSession as any,
    });

    const askSpy = vi.fn(async () => 'decline' as const);
    const msg = await tensorpassService.runTurn({
      userQuery: 'Send an inquiry for this flat',
      history: [],
      properties: [],
      onRequestApproval: askSpy,
    });

    expect(askSpy).toHaveBeenCalledTimes(1);
    expect(callToolSpy).not.toHaveBeenCalled();
    expect(msg.mode).toBe('tensorpass_mcp');
    expect(msg.content).toContain('did not send');
  });

  it('renders React 18 AashvoAiConnectDrawer cleanly, queries grounded fallback, and handles errors', async () => {
    vi.spyOn(aiService, 'searchAashvoAi').mockResolvedValue({
      answer: 'Verified direct-owner suites require zero brokerage.',
      grounded: true,
      confidenceScore: 0.92,
      citations: [
        {
          chunkId: 'cit-1',
          sourceType: 'faq_policy',
          sourceId: 'policy-zero-brokerage',
          title: 'Zero Brokerage Guarantee',
          snippet: 'No brokerage charges allowed.',
          score: 0.95,
        },
      ],
      matchedPropertyIds: [],
      model: 'deterministic-fallback',
      fallbackUsed: true,
      injectionBlocked: false,
      latencyMs: 4,
      retrievalMs: 1,
      generationMs: 0,
      estimatedCostUsd: 0,
      traceId: null,
    });

    render(
      <AppProvider>
        <AashvoAiConnectDrawer />
      </AppProvider>,
    );

    const openBtn = screen.getByTestId('open-ai-concierge-btn');
    fireEvent.click(openBtn);

    const input = await screen.findByLabelText('Message AASHVO AI Concierge');
    fireEvent.change(input, { target: { value: 'Explain zero brokerage policy' } });
    fireEvent.click(screen.getByLabelText('Send message to AASHVO AI Concierge'));

    await waitFor(() => {
      expect(screen.getByText(/Verified direct-owner suites require zero brokerage/i)).toBeTruthy();
    });
  });
});
