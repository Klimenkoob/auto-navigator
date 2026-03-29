import { Client, IMessage } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { InterruptAnswer, InterruptQuestion, ReplayActionCommand, StepResult } from '../types';

const WS_URL = process.env.REACT_APP_WS_URL || 'http://localhost:8080/ws';

type ReplayCommandHandler = (command: ReplayActionCommand) => void;
type QuestionHandler = (question: InterruptQuestion) => void;
type CompletionHandler = (data: { type: string; error?: string }) => void;

class WebSocketService {
  private client: Client;
  private connected = false;

  constructor() {
    this.client = new Client({
      webSocketFactory: () => new SockJS(WS_URL) as any,
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: (str) => console.log('[WS]', str),
    });
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.client.onConnect = () => {
        this.connected = true;
        resolve();
      };
      this.client.onStompError = (frame) => {
        console.error('[WS] STOMP error:', frame);
        reject(new Error(frame.headers?.message || 'Connection failed'));
      };
      this.client.activate();
    });
  }

  disconnect(): void {
    this.client.deactivate();
    this.connected = false;
  }

  /**
   * Subscribe to replay commands and questions for a session.
   */
  subscribeToSession(
    sessionId: string,
    onCommand: ReplayCommandHandler,
    onQuestion: QuestionHandler,
    onCompletion: CompletionHandler
  ): () => void {
    const sub1 = this.client.subscribe(
      `/topic/replay/${sessionId}`,
      (message: IMessage) => {
        const data = JSON.parse(message.body);
        if (data.type === 'COMPLETED' || data.type === 'FAILED') {
          onCompletion(data);
        } else {
          onCommand(data as ReplayActionCommand);
        }
      }
    );

    const sub2 = this.client.subscribe(
      `/topic/questions/${sessionId}`,
      (message: IMessage) => {
        onQuestion(JSON.parse(message.body) as InterruptQuestion);
      }
    );

    // Signal backend that we are subscribed and ready
    this.client.publish({
      destination: '/app/replay.ready',
      body: JSON.stringify({ sessionId }),
    });

    // Return unsubscribe function
    return () => {
      sub1.unsubscribe();
      sub2.unsubscribe();
    };
  }

  /**
   * Send step execution result to backend.
   */
  sendStepResult(result: StepResult): void {
    this.client.publish({
      destination: '/app/replay.stepResult',
      body: JSON.stringify(result),
    });
  }

  /**
   * Send user's answer to an interrupt question.
   */
  sendAnswer(answer: InterruptAnswer): void {
    this.client.publish({
      destination: '/app/replay.answer',
      body: JSON.stringify(answer),
    });
  }

  /**
   * Signal that user completed a manual step action.
   */
  sendManualDone(sessionId: string): void {
    this.client.publish({
      destination: '/app/replay.manualDone',
      body: JSON.stringify({ sessionId }),
    });
  }
}

export const wsService = new WebSocketService();
