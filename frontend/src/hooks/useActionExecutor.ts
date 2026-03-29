import { useCallback } from 'react';
import { ReplayActionCommand, StepResult, PageElement, SelectOption } from '../types';
import {
  extractSemanticInfo, extractTargetText, extractContainerHint,
  generateXPath, generateCSSSelector, extractSelectOptions
} from './useSemanticExtractor';

const PANEL_SELECTOR = '[data-auto-navigator]';

/**
 * Hook that executes replay commands in the current browser.
 *
 * This is the "in-browser Playwright" — it performs clicks, fills, navigations
 * programmatically inside the same browser session the employee is using.
 */
export function useActionExecutor() {

  /**
   * Find a DOM element using semantic matching (same page, same browser).
   *
   * Priority:
   * 1. Exact text match on targetText
   * 2. CSS selector
   * 3. XPath
   * 4. Fuzzy text match
   */
  const findElement = useCallback((command: ReplayActionCommand): HTMLElement | null => {
    // 1. Find by targetText — semantic match
    if (command.targetText) {
      const el = findByText(command.targetText, command.elementTag, command.containerHint);
      if (el) return el;
    }

    // 2. Find by CSS selector
    if (command.cssSelector) {
      try {
        const el = document.querySelector(command.cssSelector) as HTMLElement | null;
        if (el && isVisible(el) && !el.closest(PANEL_SELECTOR)) return el;
      } catch { /* invalid selector */ }
    }

    // 3. Find by XPath
    if (command.xpath) {
      try {
        const result = document.evaluate(
          command.xpath, document, null,
          XPathResult.FIRST_ORDERED_NODE_TYPE, null
        );
        const el = result.singleNodeValue as HTMLElement | null;
        if (el && isVisible(el) && !el.closest(PANEL_SELECTOR)) return el;
      } catch { /* invalid xpath */ }
    }

    // 4. Fuzzy text match
    if (command.targetText) {
      const el = findByFuzzyText(command.targetText, command.elementTag);
      if (el) return el;
    }

    return null;
  }, []);

  /**
   * Execute a single replay step.
   */
  const executeStep = useCallback(async (command: ReplayActionCommand): Promise<StepResult> => {
    const result: StepResult = {
      sessionId: command.sessionId,
      stepIndex: command.stepIndex,
      success: false,
      currentUrl: window.location.href,
    };

    try {
      switch (command.actionType) {
        case 'NAVIGATION': {
          if (command.url && command.url !== window.location.href) {
            window.location.href = command.url;
            // Wait for navigation
            await waitForNavigation(5000);
          }
          result.success = true;
          break;
        }

        case 'CLICK': {
          const el = findElement(command);
          if (!el) {
            result.error = `Element not found: "${command.targetText}"`;
            break;
          }
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          await delay(300);
          highlightElement(el);
          el.click();
          // Wait for React re-render / page transition
          await delay(800);
          result.success = true;
          break;
        }

        case 'INPUT': {
          const el = findElement(command) as HTMLInputElement | HTMLTextAreaElement | null;
          if (!el) {
            result.error = `Input element not found: "${command.targetText}"`;
            break;
          }
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          highlightElement(el);
          el.focus();
          // React-compatible value setting
          setNativeValue(el, command.value || '');
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          result.success = true;
          break;
        }

        case 'SELECT_CHANGE': {
          const el = findElement(command) as HTMLSelectElement | null;
          if (!el) {
            result.error = `Select element not found: "${command.targetText}"`;
            break;
          }
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          highlightElement(el);
          el.focus();

          // React-compatible: use native setter to bypass React's controlled component
          const nativeSelectSetter = Object.getOwnPropertyDescriptor(
            window.HTMLSelectElement.prototype, 'value'
          )?.set;
          if (nativeSelectSetter) {
            nativeSelectSetter.call(el, command.value || '');
          } else {
            el.value = command.value || '';
          }

          // Trigger all events React listens to
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          await delay(300);
          result.success = true;
          break;
        }

        case 'KEY_PRESS': {
          const el = findElement(command) || document.activeElement as HTMLElement;
          if (el) {
            const keyEvent = new KeyboardEvent('keydown', {
              key: command.key || '',
              bubbles: true,
              cancelable: true,
            });
            el.dispatchEvent(keyEvent);
          }
          result.success = true;
          break;
        }

        case 'SCROLL': {
          window.scrollBy(0, 300);
          result.success = true;
          break;
        }

        default:
          result.error = `Unknown action type: ${command.actionType}`;
      }
    } catch (err) {
      result.error = `Execution error: ${err instanceof Error ? err.message : String(err)}`;
    }

    result.currentUrl = window.location.href;

    // On failure, collect all interactive elements on the page for AI recovery
    if (!result.success) {
      result.pageElements = collectPageElements();
    }

    return result;
  }, [findElement]);

  return { executeStep };
}

// ── Element finding helpers ──

function findByText(
  targetText: string,
  elementTag?: string,
  containerHint?: string
): HTMLElement | null {
  // Try targeted search first, then broad search if no results.
  // React apps often render buttons as <div> or <span> without role="button",
  // and React's onClick doesn't set the DOM onclick attribute.
  const targetedSelector = elementTag
    ? elementTag.toLowerCase()
    : 'button, a, input, select, textarea, [role="button"], [role="link"], [role="tab"], [onclick]';

  const broadSelector = 'button, a, input, select, textarea, div, span, [role="button"], [role="link"], [role="tab"]';

  let candidates = findTextCandidates(targetText, targetedSelector, containerHint);
  if (candidates.length === 0 && !elementTag) {
    // Broaden search to include div/span (React components)
    candidates = findTextCandidates(targetText, broadSelector, containerHint);
  }
  if (candidates.length === 0 && elementTag) {
    // elementTag mismatch — try without tag restriction
    candidates = findTextCandidates(targetText, broadSelector, containerHint);
  }

  if (candidates.length === 0) return null;

  // Sort by text length ascending — prefer the most specific (smallest) element.
  // This prevents matching a giant form container when a small card matches too.
  candidates.sort((a, b) => (a.textContent?.length || 0) - (b.textContent?.length || 0));

  if (candidates.length === 1) return candidates[0];

  // Disambiguate by container hint
  if (containerHint) {
    for (const el of candidates) {
      const container = el.closest('section, fieldset, form, [aria-label], [class*="card"], [class*="panel"], [class*="block"]');
      if (container) {
        const containerText = container.textContent?.toLowerCase() || '';
        if (containerText.includes(containerHint.toLowerCase())) {
          return el;
        }
      }
    }
  }

  // Prefer buttons/links over divs/spans
  const interactive = candidates.find(el =>
    ['BUTTON', 'A', 'INPUT', 'SELECT'].includes(el.tagName) ||
    el.getAttribute('role') === 'button'
  );
  return interactive || candidates[0];
}

function findTextCandidates(
  targetText: string,
  selector: string,
  containerHint?: string
): HTMLElement[] {
  const elements = document.querySelectorAll(selector);
  const candidates: HTMLElement[] = [];
  const normalTarget = normalizeForMatch(targetText);
  const plainTarget = stripEmoji(targetText).trim().toLowerCase();

  for (const el of elements) {
    if (!isVisible(el as HTMLElement)) continue;
    if ((el as HTMLElement).closest(PANEL_SELECTOR)) continue;

    // For div/span: skip large text blocks (not button-like)
    const tag = el.tagName;
    if ((tag === 'DIV' || tag === 'SPAN') && (el.textContent || '').length > 200) continue;

    const text = getElementText(el as HTMLElement);
    if (text) {
      const normalText = normalizeForMatch(text);
      // Match with normalized text (handles emoji spacing differences)
      if (normalText.includes(normalTarget)) {
        candidates.push(el as HTMLElement);
      }
      // Also match without emoji at all ("Паспорт РФ" matches "🪪 Паспорт РФ")
      else if (plainTarget.length > 2) {
        const plainText = stripEmoji(text).trim().toLowerCase();
        if (plainText.includes(plainTarget) || plainTarget.includes(plainText)) {
          candidates.push(el as HTMLElement);
        }
      }
    }

    // Check aria-label
    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel && normalizeForMatch(ariaLabel).includes(normalTarget)) {
      candidates.push(el as HTMLElement);
    }

    // Check placeholder
    const placeholder = (el as HTMLInputElement).placeholder;
    if (placeholder && placeholder.toLowerCase().includes(targetText.toLowerCase())) {
      candidates.push(el as HTMLElement);
    }

    // Check associated label (by "for" attribute)
    if ((el as HTMLInputElement).id) {
      const label = document.querySelector(`label[for="${(el as HTMLInputElement).id}"]`);
      if (label?.textContent?.toLowerCase().includes(targetText.toLowerCase())) {
        candidates.push(el as HTMLElement);
        continue;
      }
    }

    // Check parent <label> — covers <label>Text<input/></label> pattern
    const parentLabel = el.closest('label');
    if (parentLabel) {
      const labelText = Array.from(parentLabel.childNodes)
        .filter(n => n.nodeType === Node.TEXT_NODE)
        .map(n => n.textContent?.trim())
        .join(' ')
        .trim();
      if (labelText && labelText.toLowerCase().includes(targetText.toLowerCase())) {
        candidates.push(el as HTMLElement);
        continue;
      }
      // Also check full label textContent (minus input value)
      if (parentLabel.textContent?.toLowerCase().includes(targetText.toLowerCase())) {
        candidates.push(el as HTMLElement);
        continue;
      }
    }

    // Check by name attribute (e.g. targetText was derived from name)
    const nameAttr = (el as HTMLInputElement).name;
    if (nameAttr && targetText.toLowerCase().includes(nameAttr.toLowerCase())) {
      candidates.push(el as HTMLElement);
    }
  }

  // Deduplicate (an element can match via text, aria-label, placeholder, etc.)
  return [...new Set(candidates)];
}

function findByFuzzyText(targetText: string, elementTag?: string): HTMLElement | null {
  // Include div/span for React components that don't use semantic HTML
  const selector = elementTag
    ? elementTag.toLowerCase()
    : 'button, a, input, select, textarea, div, span, [role="button"]';

  const elements = document.querySelectorAll(selector);
  let bestMatch: HTMLElement | null = null;
  let bestScore = 0;
  const threshold = 0.3;

  for (const el of elements) {
    if (!isVisible(el as HTMLElement)) continue;
    if ((el as HTMLElement).closest(PANEL_SELECTOR)) continue;

    // For div/span: skip large blocks (not button-like)
    const tag = el.tagName;
    if ((tag === 'DIV' || tag === 'SPAN') && (el.textContent || '').length > 100) continue;

    let text = getElementText(el as HTMLElement) || '';
    if (!text && el.closest('label')) {
      text = el.closest('label')!.textContent?.trim() || '';
    }
    const score = fuzzyScore(targetText.toLowerCase(), text.toLowerCase());

    if (score > threshold && score > bestScore) {
      bestScore = score;
      bestMatch = el as HTMLElement;
    }
  }

  return bestMatch;
}

/**
 * Simple word-overlap fuzzy score.
 */
function fuzzyScore(a: string, b: string): number {
  const wordsA = new Set(a.split(/\s+/).filter(w => w.length > 1));
  const wordsB = new Set(b.split(/\s+/).filter(w => w.length > 1));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let overlap = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) overlap++;
  }

  return overlap / Math.max(wordsA.size, wordsB.size);
}

/** Strip emoji characters from a string */
function stripEmoji(str: string): string {
  return str.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu, '');
}

/** Normalize text for comparison: lowercase, collapse whitespace, add space around emoji */
function normalizeForMatch(str: string): string {
  return str
    .toLowerCase()
    .replace(/([\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}])/gu, ' $1 ')  // space around emoji
    .replace(/\s+/g, ' ')  // collapse whitespace
    .trim();
}

/**
 * For non-interactive elements (DIV, SPAN, LABEL, etc.), try to find a better
 * click target: a button, link, or input inside. If the element IS interactive
 * (button, a, input), return it as-is.
 *
 * This handles React patterns where a visual "card" is a <div> with an onClick,
 * but the actual click handler might be on an inner <button> or <a>.
 */
function resolveClickTarget(el: HTMLElement): HTMLElement {
  const interactiveTags = new Set(['BUTTON', 'A']);
  // If already a button or link, use directly
  if (interactiveTags.has(el.tagName) || el.getAttribute('role') === 'button') {
    return el;
  }
  // Look for a visible button/link child (NOT input — hidden radios inside cards break clicks)
  const child = el.querySelector('button, a, [role="button"]') as HTMLElement | null;
  if (child && isVisible(child)) {
    return child;
  }
  // No button/link child — click the element itself.
  // For DIV/SPAN with React onClick, the click event bubbles through React's delegation.
  return el;
}

function getElementText(el: HTMLElement): string {
  return (el.textContent || el.innerText || '').trim();
}

function isVisible(el: HTMLElement): boolean {
  if (!el.offsetParent && el.tagName !== 'BODY') return false;
  const style = getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
}

/**
 * Set value on a React-controlled input.
 * React overrides the native setter, so we need to call it directly.
 */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype, 'value'
  )?.set;
  const nativeTextareaValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype, 'value'
  )?.set;

  if (el.tagName === 'TEXTAREA' && nativeTextareaValueSetter) {
    nativeTextareaValueSetter.call(el, value);
  } else if (nativeInputValueSetter) {
    nativeInputValueSetter.call(el, value);
  } else {
    el.value = value;
  }
}

function highlightElement(el: HTMLElement) {
  const prev = el.style.outline;
  el.style.outline = '3px solid #4CAF50';
  setTimeout(() => { el.style.outline = prev; }, 1500);
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function waitForNavigation(timeoutMs: number): Promise<void> {
  return new Promise(resolve => {
    const start = Date.now();
    const check = () => {
      if (document.readyState === 'complete' || Date.now() - start > timeoutMs) {
        resolve();
      } else {
        requestAnimationFrame(check);
      }
    };
    check();
  });
}

/**
 * Collect all interactive elements on the current page.
 * Sent to backend when a step fails, so AI can analyze the DOM
 * and suggest a corrected action.
 */
function collectPageElements(): PageElement[] {
  const selector = 'button, a, input, select, textarea, [role="button"], [role="link"], [role="tab"], [onclick]';
  const elements = document.querySelectorAll(selector);
  const result: PageElement[] = [];

  for (const el of elements) {
    const htmlEl = el as HTMLElement;
    // Skip invisible elements and panel elements
    if (!isVisible(htmlEl)) continue;
    if (htmlEl.closest(PANEL_SELECTOR)) continue;

    const semantic = extractSemanticInfo(htmlEl);
    const text = extractTargetText(htmlEl);
    const container = extractContainerHint(htmlEl);

    const pageEl: PageElement = {
      tag: htmlEl.tagName,
      text: text || getElementText(htmlEl) || undefined,
      ariaLabel: semantic.ariaLabel,
      placeholder: semantic.placeholder,
      name: semantic.name,
      id: semantic.id,
      type: semantic.type,
      role: htmlEl.getAttribute('role') || undefined,
      cssSelector: generateCSSSelector(htmlEl),
      xpath: generateXPath(htmlEl),
      containerText: container,
      visible: true,
    };

    // For select elements, include options
    if (htmlEl.tagName === 'SELECT') {
      pageEl.options = extractSelectOptions(htmlEl as HTMLSelectElement);
    }

    result.push(pageEl);
  }

  return result;
}
