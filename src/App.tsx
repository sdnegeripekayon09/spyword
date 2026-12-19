import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameSocketClient, type ConnectionStatus } from './client/wsClient';
import { HostView } from './components/HostView';
import { LandingView } from './components/LandingView';
import { PlayerView } from './components/PlayerView';
import { ThreeStage } from './components/ThreeStage';
import { normalizeRoomCode } from './game/rules';
import type { RoomSnapshot, TopicDeck } from './game/types';

const CUSTOM_TOPICS_KEY = 'saksi_bayangan_custom_topics_v1';

function loadCustomTopics(): TopicDeck[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_TOPICS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TopicDeck[]) : [];
  } catch {
    return [];
  }
}

function saveCustomTopics(topics: TopicDeck[]): void {
  try {
    window.localStorage.setItem(CUSTOM_TOPICS_KEY, JSON.stringify(topics));
  } catch {
    // Ignore storage issues gracefully
  }
}

export function App() {
  const clientRef = useRef<GameSocketClient | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [roomState, setRoomState] = useState<RoomSnapshot | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [customTopics, setCustomTopics] = useState<TopicDeck[]>(() => loadCustomTopics());
  const [show3DForStudent, setShow3DForStudent] = useState(true);

  const initialUrlParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      room: normalizeRoomCode(params.get('room') ?? ''),
      autostart: params.get('autostart') === '1',
    };
  }, []);

  useEffect(() => {
    const client = new GameSocketClient({
      onStatus: setStatus,
      onState: (nextState) => {
        setRoomState(nextState);
        setServerError(null);
      },
      onError: (msg) => setServerError(msg),
      onSessionExpired: (msg) => {
        setRoomState(null);
        if (msg) setServerError(msg);
      },
    });
    clientRef.current = client;
    client.connect();

    if (initialUrlParams.autostart) {
      window.setTimeout(() => {
        client.createRoom();
      }, 250);
    }

    return () => {
      client.disconnect();
      clientRef.current = null;
    };
  }, [initialUrlParams.autostart]);

  // Keep body data-state attribute informative for testing and screen styling
  useEffect(() => {
    document.body.dataset.state = roomState ? `${roomState.viewerRole}:${roomState.phase}` : 'landing';
  }, [roomState]);

  const handleSaveCustomTopic = useCallback((topic: TopicDeck) => {
    setCustomTopics((prev) => {
      const next = [topic, ...prev.filter((t) => t.id !== topic.id)];
      saveCustomTopics(next);
      return next;
    });
  }, []);

  const handleDeleteCustomTopic = useCallback((topicId: string) => {
    setCustomTopics((prev) => {
      const next = prev.filter((t) => t.id !== topicId);
      saveCustomTopics(next);
      return next;
    });
  }, []);

  const stagePayload = useMemo(
    () => ({
      phase: roomState?.phase ?? 'lobby',
      players: roomState?.players ?? [],
      activeSpeakerId: roomState?.activeSpeakerId ?? null,
      accusedSpyId: roomState?.accusedSpyId ?? null,
      highlightMode: roomState
        ? roomState.viewerRole
        : ('landing' as const),
    }),
    [roomState]
  );

  const showStageLabels =
    Boolean(roomState) && (roomState?.viewerRole === 'host' || show3DForStudent);

  const dimCanvas =
    roomState?.phase === 'investigation' ||
    (roomState?.viewerRole === 'player' && roomState?.phase !== 'lobby' && show3DForStudent);

  return (
    <div className="pointer-events-none fixed inset-0 h-full w-full">
      <ThreeStage
        syncPayload={stagePayload}
        showLabels={showStageLabels}
        dimCanvas={dimCanvas}
      />

      <div className="pointer-events-none relative z-30 h-full w-full">
        {!roomState ? (
          <LandingView
            initialRoomCode={initialUrlParams.room}
            connectionStatus={status}
            serverError={serverError}
            onClearError={() => setServerError(null)}
            onCreateRoom={() => clientRef.current?.createRoom()}
            onJoinRoom={(code, name, color) => clientRef.current?.joinRoom(code, name, color)}
          />
        ) : roomState.viewerRole === 'host' ? (
          <HostView
            state={roomState}
            customTopics={customTopics}
            serverError={serverError}
            onClearError={() => setServerError(null)}
            onSelectBuiltInTopic={(id) => clientRef.current?.selectBuiltInTopic(id)}
            onSelectCustomTopic={(topic) => clientRef.current?.selectCustomTopic(topic)}
            onSaveCustomTopic={handleSaveCustomTopic}
            onDeleteCustomTopic={handleDeleteCustomTopic}
            onUpdateSettings={(s) => clientRef.current?.updateSettings(s)}
            onKickPlayer={(id) => clientRef.current?.kickPlayer(id)}
            onStartGame={() => clientRef.current?.startGame()}
            onNextPhase={() => clientRef.current?.nextPhase()}
            onSkipToDiscussion={() => clientRef.current?.skipToDiscussion()}
            onToggleTimerPause={() => clientRef.current?.toggleTimerPause()}
            onNewRound={() => clientRef.current?.newRound()}
            onLeaveRoom={() => {
              clientRef.current?.leaveRoom();
              setRoomState(null);
            }}
          />
        ) : (
          <PlayerView
            state={roomState}
            show3DBackground={show3DForStudent}
            serverError={serverError}
            onClearError={() => setServerError(null)}
            onToggle3D={() => setShow3DForStudent((v) => !v)}
            onSubmitClue={(t) => clientRef.current?.submitClue(t)}
            onSeerScan={(id) => clientRef.current?.seerScan(id)}
            onGuardianProtect={(id) => clientRef.current?.guardianProtect(id)}
            onSubmitVote={(id, cat, note) => clientRef.current?.submitVote(id, cat, note)}
            onSubmitSpyGuess={(g) => clientRef.current?.submitSpyGuess(g)}
            onLeaveRoom={() => {
              clientRef.current?.leaveRoom();
              setRoomState(null);
            }}
          />
        )}
      </div>
    </div>
  );
}

export default App;
