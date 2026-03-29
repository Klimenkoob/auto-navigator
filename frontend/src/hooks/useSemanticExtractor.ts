import { SemanticInfo, SelectOption } from '../types';

/**
 * Extract semantic information from a DOM element.
 * Walks up the DOM tree to find labels, containers, and context.
 */
export function extractSemanticInfo(element: HTMLElement): SemanticInfo {
  const info: SemanticInfo = {};

  // Direct attributes
  info.ariaLabel = element.getAttribute('aria-label') || undefined;
  info.placeholder = (element as HTMLInputElement).placeholder || undefined;
  info.title = element.title || undefined;
  info.name = (element as HTMLInputElement).name || undefined;
  info.id = element.id || undefined;
  info.type = (element as HTMLInputElement).type || undefined;

  // Text content (truncated)
  const text = element.textContent?.trim();
  if (text && text.length <= 200) {
    info.textContent = text;
  } else if (text) {
    info.textContent = text.substring(0, 200);
  }

  // Find associated label
  info.labelText = findLabelText(element);

  // Parent context
  info.parentText = findParentContext(element);

  return info;
}

/**
 * Find the visible text that best identifies this element for targeting.
 */
export function extractTargetText(element: HTMLElement): string | undefined {
  // Priority: label > aria-label > textContent > placeholder > name
  const label = findLabelText(element);
  if (label) return label;

  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel) return ariaLabel;

  const text = element.textContent?.trim();
  if (text && text.length <= 100) return text;

  const placeholder = (element as HTMLInputElement).placeholder;
  if (placeholder) return placeholder;

  const name = (element as HTMLInputElement).name;
  if (name) return name;

  return undefined;
}

/**
 * Find the container hint for disambiguation.
 */
export function extractContainerHint(element: HTMLElement): string | undefined {
  // Walk up looking for sections, fieldsets, or headings
  let current: HTMLElement | null = element.parentElement;
  let depth = 0;

  while (current && depth < 10) {
    // Fieldset legend
    if (current.tagName === 'FIELDSET') {
      const legend = current.querySelector('legend');
      if (legend?.textContent) return legend.textContent.trim();
    }

    // Section with heading
    if (['SECTION', 'DIV', 'FORM'].includes(current.tagName)) {
      const heading = current.querySelector('h1, h2, h3, h4, h5, h6, [class*="title"], [class*="header"]');
      if (heading?.textContent) {
        const text = heading.textContent.trim();
        if (text.length <= 100) return text;
      }
    }

    // Aria-label on container
    const ariaLabel = current.getAttribute('aria-label');
    if (ariaLabel) return ariaLabel;

    current = current.parentElement;
    depth++;
  }

  return undefined;
}

/**
 * Generate an XPath for the element.
 */
export function generateXPath(element: HTMLElement): string {
  // If element has ID, use shortcut
  if (element.id) {
    return `id("${element.id}")`;
  }

  const parts: string[] = [];
  let current: HTMLElement | null = element;

  while (current && current !== document.documentElement) {
    let tag = current.tagName.toLowerCase();
    const parentEl: HTMLElement | null = current.parentElement;

    if (parentEl) {
      const currentTag = current.tagName;
      const siblings = Array.from(parentEl.children).filter((c: Element) => c.tagName === currentTag);
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        tag += `[${index}]`;
      }
    }

    parts.unshift(tag);
    current = parentEl;
  }

  return '/' + parts.join('/');
}

/**
 * Generate an enhanced CSS selector for the element.
 */
export function generateCSSSelector(element: HTMLElement): string {
  // If element has ID
  if (element.id) {
    return `#${CSS.escape(element.id)}`;
  }

  const parts: string[] = [element.tagName.toLowerCase()];

  // Add safe attributes
  const safeAttrs = ['name', 'type', 'role', 'aria-label', 'data-testid', 'data-qa', 'data-cy', 'placeholder'];
  for (const attr of safeAttrs) {
    const val = element.getAttribute(attr);
    if (val) {
      parts.push(`[${attr}="${CSS.escape(val)}"]`);
      break; // One distinguishing attribute is enough
    }
  }

  // Add meaningful classes (filter utility classes)
  const utilityPattern = /^(flex|grid|block|inline|hidden|relative|absolute|p-|m-|w-|h-|text-|bg-|border|rounded|shadow|cursor|overflow)/;
  const classes = Array.from(element.classList).filter(c => !utilityPattern.test(c) && /^[a-zA-Z_]/.test(c));
  if (classes.length > 0) {
    parts.push(`.${classes.slice(0, 2).map(CSS.escape).join('.')}`);
  }

  return parts.join('');
}

/**
 * Extract options from a select element.
 */
export function extractSelectOptions(element: HTMLSelectElement): SelectOption[] {
  return Array.from(element.options).map(opt => ({
    text: opt.text,
    value: opt.value,
  }));
}

// ── Private helpers ──

function findLabelText(element: HTMLElement): string | undefined {
  // 1. <label for="id">
  if (element.id) {
    const label = document.querySelector(`label[for="${element.id}"]`);
    if (label?.textContent) return label.textContent.trim();
  }

  // 2. Parent <label>
  const parentLabel = element.closest('label');
  if (parentLabel) {
    // Get label text without the input's own text
    const clone = parentLabel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('input, select, textarea').forEach(el => el.remove());
    const text = clone.textContent?.trim();
    if (text) return text;
  }

  // 3. aria-labelledby
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelEl = document.getElementById(labelledBy);
    if (labelEl?.textContent) return labelEl.textContent.trim();
  }

  // 4. Sibling text (label right before the input)
  const prev = element.previousElementSibling;
  if (prev && ['LABEL', 'SPAN', 'DIV'].includes(prev.tagName)) {
    const text = prev.textContent?.trim();
    if (text && text.length <= 100) return text;
  }

  return undefined;
}

function findParentContext(element: HTMLElement): string | undefined {
  let current: HTMLElement | null = element.parentElement;
  let depth = 0;

  while (current && depth < 5) {
    const text = current.textContent?.trim();
    if (text && text.length > 0 && text.length <= 200 && text !== element.textContent?.trim()) {
      return text.substring(0, 200);
    }
    current = current.parentElement;
    depth++;
  }

  return undefined;
}
