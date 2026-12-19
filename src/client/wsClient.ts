import type { RoomSettings, RoomSnapshot, TopicDeck } from '../game/types';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface SessionInfo {
  roomCode: string;
  viewerRole: 'host' | 'player';
  viewerId: string;
  token: string;
}

const SESSION_KEY = 'saksi_bayangan_session_v1';

export function loadSavedSession(): SessionInfo | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionInfo>;
    if (
      typeof parsed.roomCode === 'string' &&
      (parsed.viewerRole === 'host' || parsed.viewerRole === 'player') &&
      typeof parsed.viewerId === 'string' &&
      typeof parsed.token === 'string'
    ) {
      return parsed as SessionInfo;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: SessionInfo | null): void {
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / privacy mode issues
  }
}

export interface WsClientCallbacks {
  onStatus: (status: ConnectionStatus) => void;
  onState: (state: RoomSnapshot) => void;
  onError: (message: string) => void;
  onSessionExpired: (message?: string) => void;
}

export class GameSocketClient {
  private ws: WebSocket | null = null;
  private callbacks: WsClientCallbacks;
  private manualClose = false;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private pendingQueue: string[] = [];

  constructor(callbacks: WsClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(): void {
    this.manualClose = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    this.callbacks.onStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.callbacks.onStatus('connected');

        const saved = loadSavedSession();
        if (saved && this.pendingQueue.length === 0) {
          ws.send(
            JSON.stringify({
              type: 'room:reconnect',
              roomCode: saved.roomCode,
              viewerRole: saved.viewerRole,
              token: saved.token,
            })
          );
        }

        while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
          const item = this.pendingQueue.shift();
          if (item) ws.send(item);
        }
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data));
          if (data.type === 'room:session') {
            saveSession({
              roomCode: data.roomCode,
              viewerRole: data.viewerRole,
              viewerId: data.viewerId,
              token: data.token,
            });
          } else if (data.type === 'room:state' && data.state) {
            this.callbacks.onState(data.state as RoomSnapshot);
          } else if (data.type === 'room:session_expired') {
            saveSession(null);
            this.callbacks.onSessionExpired();
          } else if (data.type === 'room:kicked') {
            saveSession(null);
            this.callbacks.onSessionExpired(data.message || 'Anda telah dikeluarkan dari ruang.');
          } else if (data.type === 'error' && data.message) {
            this.callbacks.onError(String(data.message));
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        this.ws = null;
        if (this.manualClose) {
          this.callbacks.onStatus('offline');
          return;
        }
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        // Close event will trigger reconnection
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.manualClose || this.reconnectTimer !== null) return;
    this.reconnectAttempts += 1;
    this.callbacks.onStatus('reconnecting');
    const delay = Math.min(5000, 600 * Math.pow(1.4, this.reconnectAttempts));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  public disconnect(): void {
    this.manualClose = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  private send(payload: Record<string, unknown>): void {
    const encoded = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(encoded);
    } else {
      this.pendingQueue.push(encoded);
      this.connect();
    }
  }

  public createRoom(): void {
    saveSession(null);
    this.send({ type: 'room:create' });
  }

  public joinRoom(roomCode: string, name: string, avatarColor: string): void {
    saveSession(null);
    this.send({ type: 'room:join', roomCode, name, avatarColor });
  }

  public leaveRoom(): void {
    saveSession(null);
    this.disconnect();
    this.connect();
  }

  public selectBuiltInTopic(topicId: string): void {
    this.send({ type: 'host:select_topic', topicId });
  }

  public selectCustomTopic(customTopic: TopicDeck): void {
    this.send({ type: 'host:select_topic', customTopic });
  }

  public updateSettings(settings: Partial<RoomSettings>): void {
    this.send({ type: 'host:update_settings', settings });
  }

  public kickPlayer(playerId: string): void {
    this.send({ type: 'host:kick_player', playerId });
  }

  public startGame(): void {
    this.send({ type: 'host:start_game' });
  }

  public nextPhase(): void {
    this.send({ type: 'host:next_phase' });
  }

  public skipToDiscussion(): void {
    this.send({ type: 'host:skip_to_discussion' });
  }

  public toggleTimerPause(): void {
    this.send({ type: 'host:toggle_timer_pause' });
  }

  public newRound(): void {
    this.send({ type: 'host:new_round' });
  }

  public submitClue(text: string): void {
    this.send({ type: 'player:submit_clue', text });
  }

  public seerScan(targetId: string): void {
    this.send({ type: 'player:seer_scan', targetId });
  }

  public guardianProtect(targetId: string): void {
    this.send({ type: 'player:guardian_protect', targetId });
  }

  public submitVote(targetId: string, reasonCategory: string, reasonNote: string): void {
    this.send({ type: 'player:submit_vote', targetId, reasonCategory, reasonNote });
  }

  public submitSpyGuess(guessText: string): void {
    this.send({ type: 'player:submit_spy_guess', guessText });
  }
}
