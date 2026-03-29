import { useCallback, useEffect, useRef } from 'react';
import { ActionType, RecordedEvent } from '../types';
import { sendRawEvents } from '../services/api';
import {
  extractSemanticInfo,
  extractTargetText,
  extractContainerHint,
  generateXPath,
  generateCSSSelector,
  extractSelectOptions,
} from './useSemanticExtractor';

/**
 * Flush interval — how often buffered events are sent to the backend.
 * Shorter = lower latency, higher network usage.
 * At 3s with ~50 events/flush, this is ~17 events/sec which is reasonable.
 */
const FLUSH_INTERVAL_MS = 3000;

/** Skip events inside the AutoNavigator panel itself */
const PANEL_SELECTOR = '[data-auto-navigator]';

/** Maximum buffer size before force-flush (prevents memory issues) */
const MAX_BUFFER_SIZE = 200;

/**
 * Always-on auto-recorder hook.
 *
 * Unlike useEventRecorder (which is tied to explicit start/stop of a workflow recording),
 * this hook is active from the moment the component mounts until it unmounts.
 * It captures ALL user interactions and streams them to the backend via REST.
 *
 * Events are lightweight and fire-and-forget — no workflow context, just raw actions.
 * The backend publishes them to Kafka, where KStreams session windowing groups them
 * into coherent sessions based on inactivity gaps.
 *
 * @param userId - identifier of the current user (from auth context)
 * @param enabled - whether auto-recording is active (default true)
 */
export function useAutoRecorder(userId: string, enabled: boolean = true) {
  const buffer = useRef<RecordedEvent[]>([]);
  const flushTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastUrl = useRef(window.location.href);
  const isEnabled = useRef(enabled);

  // Keep ref in sync with prop
  useEffect(() => {
    isEnabled.current = enabled;
  }, [enabled]);

  // ── Helpers ──

  const isInsidePanel = (el: HTMLElement): boolean => !!el.closest(PANEL_SELECTOR);

  const resolveClickTarget = (raw: EventTarget | null): HTMLElement | null => {
    if (!raw) return null;
    let el = raw as HTMLElement;
    if (!el.tagName) {
      el = (el as any).parentElement;
      if (!el) return null;
    }
    const interactive = el.closest('button, a, [role="button"], [type="submit"], select, input');
    return (interactive as HTMLElement) || el;
  };

  const pushEvent = useCallback((event: RecordedEvent) => {
    buffer.current.push(event);
    // Force flush if buffer is getting large
    if (buffer.current.length >= MAX_BUFFER_SIZE) {
      flushNow();
    }
  }, []);

  // ── Flush ──

  const flushNow = useCallback(async () => {
    if (buffer.current.length === 0 || !isEnabled.current) return;

    const events = buffer.current.splice(0);
    try {
      await sendRawEvents(userId, events);
    } catch (err) {
      // On failure, put events back (they'll be retried on next flush)
      console.warn('[AutoRecorder] Flush failed, requeueing', events.length, 'events');
      buffer.current.unshift(...events);
    }
  }, [userId]);

  // ── Event handlers ──

  const handleClick = useCallback((e: MouseEvent) => {
    if (!isEnabled.current) return;
    const target = resolveClickTarget(e.target);
    if (!target || isInsidePanel(target)) return;

    pushEvent({
      type: 'CLICK',
      timestamp: Date.now(),
      url: window.location.href,
      targetText: extractTargetText(target),
      containerHint: extractContainerHint(target),
      cssSelector: generateCSSSelector(target),
      xpath: generateXPath(target),
      elementTag: target.tagName,
      semanticInfo: extractSemanticInfo(target),
    });
  }, [pushEvent]);

  const handleInput = useCallback((e: Event) => {
    if (!isEnabled.current) return;
    const target = e.target as HTMLInputElement | HTMLTextAreaElement;
    if (!target || isInsidePanel(target)) return;

    const xpath = generateXPath(target);
    const masked = target.type === 'password' ? '********' : target.value;

    // Merge consecutive inputs on the same element
    const last = buffer.current[buffer.current.length - 1];
    if (last && last.type === 'INPUT' && last.xpath === xpath && last.url === window.location.href) {
      last.value = masked;
      last.timestamp = Date.now();
      return;
    }

    pushEvent({
      type: 'INPUT',
      timestamp: Date.now(),
      url: window.location.href,
      targetText: extractTargetText(target),
      containerHint: extractContainerHint(target),
      cssSelector: generateCSSSelector(target),
      xpath,
      elementTag: target.tagName,
      value: masked,
      semanticInfo: extractSemanticInfo(target),
    });
  }, [pushEvent]);

  const handleSelectChange = useCallback((e: Event) => {
    if (!isEnabled.current) return;
    const target = e.target as HTMLSelectElement;
    if (!target || target.tagName !== 'SELECT' || isInsidePanel(target)) return;

    pushEvent({
      type: 'SELECT_CHANGE',
      timestamp: Date.now(),
      url: window.location.href,
      targetText: extractTargetText(target),
      containerHint: extractContainerHint(target),
      cssSelector: generateCSSSelector(target),
      xpath: generateXPath(target),
      elementTag: target.tagName,
      value: target.value,
      semanticInfo: extractSemanticInfo(target),
      selectOptions: extractSelectOptions(target),
    });
  }, [pushEvent]);

  const handleKeydown = useCallback((e: KeyboardEvent) => {
    if (!isEnabled.current) return;
    const target = e.target as HTMLElement;
    if (isInsidePanel(target)) return;

    // Only track special keys and Ctrl/Cmd combos
    const TRACKED_KEYS = new Set([
      'Enter', 'Tab', 'Escape', 'Backspace', 'Delete',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    ]);
    const isSpecial = TRACKED_KEYS.has(e.key);
    const isCombo = (e.ctrlKey || e.metaKey) && e.key.length === 1;
    if (!isSpecial && !isCombo) return;

    pushEvent({
      type: 'KEY_PRESS',
      timestamp: Date.now(),
      url: window.location.href,
      targetText: extractTargetText(target),
      cssSelector: generateCSSSelector(target),
      xpath: generateXPath(target),
      elementTag: target.tagName,
      key: isCombo ? `Ctrl+${e.key.toUpperCase()}` : e.key,
      semanticInfo: extractSemanticInfo(target),
    });
  }, [pushEvent]);

  const handleNavigation = useCallback(() => {
    if (!isEnabled.current) return;
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl.current) {
      pushEvent({
        type: 'NAVIGATION',
        timestamp: Date.now(),
        url: currentUrl,
      });
      lastUrl.current = currentUrl;
    }
  }, [pushEvent]);

  // ── Lifecycle: attach/detach listeners ──

  useEffect(() => {
    if (!enabled) return;

    // Capture phase — see events before React handles them
    document.addEventListener('click', handleClick, true);
    document.addEventListener('input', handleInput, true);
    document.addEventListener('change', handleSelectChange, true);
    document.addEventListener('keydown', handleKeydown, true);
    window.addEventListener('popstate', handleNavigation);

    // Intercept history API for SPA navigation
    const origPush = history.pushState;
    const origReplace = history.replaceState;
    history.pushState = function (...args) {
      origPush.apply(this, args);
      handleNavigation();
    };
    history.replaceState = function (...args) {
      origReplace.apply(this, args);
      handleNavigation();
    };

    // Start periodic flush
    flushTimer.current = setInterval(flushNow, FLUSH_INTERVAL_MS);

    // Initial navigation event
    pushEvent({
      type: 'NAVIGATION',
      timestamp: Date.now(),
      url: window.location.href,
    });

    console.log('[AutoRecorder] Started for user:', userId);

    return () => {
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('input', handleInput, true);
      document.removeEventListener('change', handleSelectChange, true);
      document.removeEventListener('keydown', handleKeydown, true);
      window.removeEventListener('popstate', handleNavigation);

      history.pushState = origPush;
      history.replaceState = origReplace;

      if (flushTimer.current) {
        clearInterval(flushTimer.current);
        flushTimer.current = null;
      }

      // Final flush on unmount
      flushNow();

      console.log('[AutoRecorder] Stopped');
    };
  }, [enabled, userId, handleClick, handleInput, handleSelectChange, handleKeydown, handleNavigation, flushNow, pushEvent]);

  return { flushNow };
}
