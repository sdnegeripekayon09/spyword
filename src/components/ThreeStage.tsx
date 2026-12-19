import { useEffect, useRef } from 'react';
import { ClassroomStageBridge, type StageSyncPayload } from '../game/stageBridge';

const ORDERED_ENGINE_SCRIPTS: readonly string[] = [
  './lib/three.min.js',
  './js/config.js',
  './js/levels.js',
  './js/textures.js',
  './js/world.js',
  './js/contraptions.js',
  './js/units.js',
  './js/vfx-post.js',
  './js/audio.js',
  './js/simulation.js',
  // Note: ./js/hud.js is intentionally omitted so Clockwork Sanctum's old single-player HUD stays hidden.
  './js/main.js',
];

function loadClassicScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-sanctum-src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = false;
    script.dataset.sanctumSrc = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
    document.body.appendChild(script);
  });
}

interface ThreeStageProps {
  syncPayload: StageSyncPayload;
  showLabels: boolean;
  dimCanvas?: boolean;
}

export function ThreeStage({ syncPayload, showLabels, dimCanvas = false }: ThreeStageProps) {
  const bridgeRef = useRef<ClassroomStageBridge | null>(null);
  const labelsRef = useRef<HTMLDivElement | null>(null);
  const latestPayloadRef = useRef<StageSyncPayload>(syncPayload);
  const showLabelsRef = useRef<boolean>(showLabels);
  const bootedRef = useRef(false);

  latestPayloadRef.current = syncPayload;
  showLabelsRef.current = showLabels;

  // Boot the existing Three.js Clockwork Sanctum island once and attach StageBridge
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;

    const bridge = new ClassroomStageBridge();
    bridgeRef.current = bridge;

    let pollId: number | null = null;
    let cancelled = false;

    const tryMountBridge = () => {
      if (cancelled) return;
      const mounted = bridge.mount(labelsRef.current);
      if (mounted) {
        bridge.setLabelsVisible(showLabelsRef.current);
        bridge.sync(latestPayloadRef.current);
        if (pollId !== null) {
          window.clearInterval(pollId);
          pollId = null;
        }
      }
    };

    void (async () => {
      try {
        for (const src of ORDERED_ENGINE_SCRIPTS) {
          await loadClassicScript(src);
        }
        // Poll briefly until main.js finishes initializing window.GAME.scene
        pollId = window.setInterval(tryMountBridge, 120);
        tryMountBridge();
      } catch {
        // Ignore script load issue gracefully
      }
    })();

    return () => {
      cancelled = true;
      if (pollId !== null) window.clearInterval(pollId);
      bridge.dispose();
    };
  }, []);

  // Push live state deltas into the 3D stage without re-mounting WebGL
  useEffect(() => {
    bridgeRef.current?.sync(syncPayload);
  }, [syncPayload]);

  useEffect(() => {
    bridgeRef.current?.setLabelsVisible(showLabels);
  }, [showLabels]);

  return (
    <>
      <div
        ref={labelsRef}
        className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
        aria-hidden="true"
      />
      {dimCanvas && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-200"
          style={{ background: 'rgba(20, 32, 48, 0.34)' }}
          aria-hidden="true"
        />
      )}
    </>
  );
}
