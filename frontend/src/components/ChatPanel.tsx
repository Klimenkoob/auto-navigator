import React, { useState, useEffect, useRef, useCallback } from 'react';
import { SyntheticNodeDto, SyntheticWorkflowDto, ChatMessage, SelectOption } from '../types';
import { listWorkflows, getChatWorkflowTree, chatSubmit } from '../services/api';

/**
 * ChatPanel — conversational chat mode that walks through a synthetic workflow tree,
 * asks the user questions for each variable/branch, and auto-fills the form.
 *
 * Built on a2a interaction pattern with synthetic WF as the conversation driver.
 *
 * Submit behavior:
 *   - After each "Продолжить"/"Далее"/"Завершить" navigation action, a fake submit
 *     request is sent to the backend via POST /api/chat/submit.
 */

interface Props {
  onClose: () => void;
}

interface ChatStep {
  type: 'input' | 'select' | 'branch' | 'action' | 'checkbox';
  node: SyntheticNodeDto;
  label: string;
  fieldType: string;
  variableName?: string;
  options?: SelectOption[];
  placeholder?: string;
  branchChildren?: SyntheticNodeDto[];
  isNavigation?: boolean; // true for Продолжить/Далее/Завершить buttons
}

type Phase = 'loading' | 'greeting' | 'select_workflow' | 'chatting' | 'executing' | 'done';

export const ChatPanel: React.FC<Props> = ({ onClose }) => {
  const [phase, setPhase] = useState<Phase>('loading');
  const [workflows, setWorkflows] = useState<SyntheticWorkflowDto[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [chatSteps, setChatSteps] = useState<ChatStep[]>([]);
  const [collectedValues, setCollectedValues] = useState<Record<string, string>>({});
  const [waitingForInput, setWaitingForInput] = useState(false);
  const [currentOptions, setCurrentOptions] = useState<SelectOption[] | null>(null);
  const [currentBranchChildren, setCurrentBranchChildren] = useState<SyntheticNodeDto[] | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input when waiting
  useEffect(() => {
    if (waitingForInput) inputRef.current?.focus();
  }, [waitingForInput]);

  // Load workflows on mount and greet the user
  useEffect(() => {
    (async () => {
      try {
        const wfs = await listWorkflows();
        setWorkflows(wfs);
        addAssistantMessage('Здравствуйте! Чем могу помочь?');
        setPhase('greeting');
        setWaitingForInput(true);
      } catch {
        addAssistantMessage('Ошибка загрузки. Попробуйте позже.');
        setPhase('done');
      }
    })();
  }, []);

  const addAssistantMessage = useCallback((text: string, options?: { label: string; value: string }[], inputType?: string) => {
    setMessages(prev => [...prev, {
      id: `msg-${Date.now()}-${Math.random()}`,
      role: 'assistant',
      text,
      options,
      inputType,
      waitingForInput: !!inputType || (options && options.length > 0),
    }]);
  }, []);

  const addUserMessage = useCallback((text: string) => {
    setMessages(prev => [...prev, {
      id: `msg-${Date.now()}-${Math.random()}`,
      role: 'user',
      text,
    }]);
  }, []);

  /**
   * Analyze the WF tree and extract a linear sequence of questions.
   * Handles branching by detecting:
   * 1. Nodes with isBranchPoint=true → present branch children as choices
   * 2. Multiple CLICK siblings with same containerHint → identification-type choices
   * 3. Variable nodes → input questions
   * 4. Navigation CLICKs (Продолжить/Далее/Завершить) → auto-execute + fake submit
   */
  const analyzeTree = useCallback((rootNodes: SyntheticNodeDto[]): ChatStep[] => {
    const steps: ChatStep[] = [];
    const seenVariables = new Set<string>();
    const visitedNodeIds = new Set<string>(); // DAG dedup: prevent visiting convergent nodes twice

    const isNavigationButton = (node: SyntheticNodeDto): boolean => {
      const text = (node.targetText || '').toLowerCase();
      return node.actionType === 'CLICK' && (
        text.includes('продолжить') || text.includes('далее') ||
        text.includes('завершить') || text.includes('оформить')
      );
    };

    const getFieldType = (node: SyntheticNodeDto): string => {
      if (node.actionType === 'SELECT_CHANGE') return 'select';
      const css = node.cssSelector || '';
      if (css.includes('type="date"') || css.includes('[type=date]')) return 'date';
      if (css.includes('type="email"') || css.includes('[type=email]')) return 'email';
      if (css.includes('type="tel"') || css.includes('[type=tel]')) return 'tel';
      if (css.includes('type="number"') || css.includes('[type=number]')) return 'number';
      if (css.includes('type="checkbox"') || css.includes('[type=checkbox]')) return 'checkbox';
      // Infer from name
      const name = node.variableName || '';
      if (name.includes('date') || name.includes('Date')) return 'date';
      if (name.includes('email') || name.includes('Email')) return 'email';
      if (name.includes('phone') || name.includes('Phone')) return 'tel';
      if (name.includes('amount') || name.includes('income') || name.includes('Amount')) return 'number';
      return 'text';
    };

    const extractLabel = (node: SyntheticNodeDto): string => {
      return node.targetText || node.variableName || node.cssSelector || 'поле';
    };

    /**
     * Build a human-readable label for a CLICK branch option.
     * targetText is often garbage (entire container text or emoji),
     * so look for the first distinctive containerHint in the subtree.
     */
    const describeBranchOption = (node: SyntheticNodeDto): string => {
      // Skip the node's own containerHint — all siblings share it, so it can't distinguish
      const ownContainer = node.containerHint;
      const genericContainers = new Set(['Персональные данные', '', ownContainer || '']);
      const hints: string[] = [];
      const visited = new Set<string>();

      const walk = (n: SyntheticNodeDto) => {
        if (visited.has(n.id) || hints.length >= 2) return;
        visited.add(n.id);
        const hint = n.containerHint;
        if (hint && !genericContainers.has(hint) && !hints.includes(hint)) {
          hints.push(hint);
        }
        if (n.isVariable && n.targetText && hints.length === 0) {
          hints.push(n.targetText);
        }
        for (const child of n.children.filter(c => c.moderationStatus === 'APPROVED')) {
          walk(child);
        }
      };
      // Start from children — node's own hints are shared by all siblings
      for (const child of node.children.filter(c => c.moderationStatus === 'APPROVED')) {
        walk(child);
      }

      if (hints.length > 0) return hints[0];
      const text = node.targetText;
      if (text && text.length > 3 && text.length < 40) return text;
      return node.targetText || 'Вариант';
    };

    const walkNode = (node: SyntheticNodeDto) => {
      // DAG dedup: skip already-visited nodes (convergent paths)
      if (visitedNodeIds.has(node.id)) return;
      visitedNodeIds.add(node.id);

      // Skip non-approved
      if (node.moderationStatus !== 'APPROVED') return;

      // ---- Branch point with isBranchPoint flag ----
      if (node.isBranchPoint && node.children.length > 0) {
        // This is a SELECT_CHANGE or similar that has branches
        const branchOptions = node.children
          .filter(c => c.moderationStatus === 'APPROVED' && c.branchCondition)
          .map(c => ({
            text: c.branchCondition!,
            value: c.branchCondition!,
          }));

        if (branchOptions.length > 0) {
          // Use the select options from the node if available (they have human-readable labels)
          const nodeSelectOptions = findSelectOptionsInSubtree(node);
          const displayOptions = nodeSelectOptions.length > 0 ? nodeSelectOptions : branchOptions;

          steps.push({
            type: 'branch',
            node,
            label: extractLabel(node),
            fieldType: 'select',
            variableName: node.variableName || `branch_${node.id}`,
            options: displayOptions,
            branchChildren: node.children.filter(c => c.moderationStatus === 'APPROVED'),
          });
          // Don't walk children here — they'll be expanded when user makes a choice
          return;
        }
      }

      // ---- Variable input node ----
      if (node.isVariable && node.variableName) {
        if (seenVariables.has(node.variableName)) return; // Skip duplicates
        seenVariables.add(node.variableName);

        const fieldType = getFieldType(node);
        if (fieldType === 'checkbox') {
          steps.push({
            type: 'checkbox',
            node,
            label: extractLabel(node),
            fieldType: 'checkbox',
            variableName: node.variableName,
          });
        } else if (node.actionType === 'SELECT_CHANGE' && node.selectOptions && node.selectOptions.length > 0) {
          steps.push({
            type: 'select',
            node,
            label: extractLabel(node),
            fieldType: 'select',
            variableName: node.variableName,
            options: node.selectOptions.filter(o => o.value !== ''),
          });
        } else {
          steps.push({
            type: 'input',
            node,
            label: extractLabel(node),
            fieldType,
            variableName: node.variableName,
            placeholder: node.value || undefined,
          });
        }
      }

      // ---- Detection of implicit branches (multiple CLICK siblings) ----
      // When walking children: if we see multiple CLICKs that are NOT navigation buttons,
      // they might be branch choices (like identification type: passport/phone/license/gosuslugi)
      if (node.children.length > 1) {
        const clickChildren = node.children.filter(c =>
          c.moderationStatus === 'APPROVED' &&
          c.actionType === 'CLICK' &&
          !isNavigationButton(c) &&
          !c.isVariable
        );

        if (clickChildren.length > 1) {
          // Check if these look like alternative choices (different paths from same point)
          const allHaveDifferentPaths = clickChildren.every(c => c.children.length > 0);
          if (allHaveDifferentPaths) {
            // Try to get a meaningful label from containerHint or semanticInfo
            const commonContainer = clickChildren[0]?.containerHint;
            const branchLabel = commonContainer || 'Выберите вариант';

            // Build options with human-readable labels.
            // targetText for CLICK nodes is often garbage (entire container text or emoji),
            // so we look deeper: find the first distinctive containerHint in the subtree.
            const branchOptions = clickChildren.map(c => {
              const label = describeBranchOption(c);
              return { text: label, value: c.id };
            });

            steps.push({
              type: 'branch',
              node,
              label: branchLabel,
              fieldType: 'select',
              variableName: `implicit_branch_${node.id}`,
              options: branchOptions,
              branchChildren: clickChildren,
            });
            return; // Don't walk children — will be expanded on choice
          }
        }
      }

      // ---- Navigation button → marks a page boundary ----
      if (isNavigationButton(node)) {
        steps.push({
          type: 'action',
          node,
          label: node.targetText || 'Далее',
          fieldType: 'action',
          isNavigation: true,
        });
      }

      // ---- Walk children (for non-branch nodes) ----
      const sortedChildren = [...node.children]
        .filter(c => c.moderationStatus === 'APPROVED')
        .sort((a, b) => b.hitCount - a.hitCount);

      // Pick the highest-hitCount path when there are duplicates
      const uniqueChildren = deduplicateChildren(sortedChildren);
      for (const child of uniqueChildren) {
        walkNode(child);
      }
    };

    // Start walking from roots
    const sortedRoots = [...rootNodes].sort((a, b) => b.hitCount - a.hitCount);
    for (const root of sortedRoots) {
      walkNode(root);
    }

    return steps;
  }, []);

  /**
   * Find SelectOption[] in a subtree — uses node's selectOptions if available,
   * otherwise builds from branch conditions with human-readable labels.
   */
  const findSelectOptionsInSubtree = (node: SyntheticNodeDto): SelectOption[] => {
    // If the node itself has selectOptions (from SELECT_CHANGE recording), use them
    if (node.selectOptions && node.selectOptions.length > 0) {
      return node.selectOptions.filter(o => o.value !== '');
    }

    // Otherwise, collect unique options from branch conditions
    const options: SelectOption[] = [];
    for (const child of node.children) {
      if (child.branchCondition && child.moderationStatus === 'APPROVED') {
        const label = humanizeValue(child.branchCondition);
        if (!options.find(o => o.value === child.branchCondition)) {
          options.push({ text: label, value: child.branchCondition! });
        }
      }
    }
    return options;
  };

  /**
   * Deduplicate child nodes that represent the same step from different recordings.
   * Keep the one with highest hitCount.
   */
  const deduplicateChildren = (children: SyntheticNodeDto[]): SyntheticNodeDto[] => {
    const groups = new Map<string, SyntheticNodeDto>();
    for (const child of children) {
      const key = `${child.actionType}|${child.targetText || ''}|${child.cssSelector || ''}|${child.variableName || ''}`;
      const existing = groups.get(key);
      if (!existing || child.hitCount > existing.hitCount) {
        groups.set(key, child);
      }
    }
    return Array.from(groups.values()).sort((a, b) => b.hitCount - a.hitCount);
  };

  const humanizeValue = (value: string): string => {
    const map: Record<string, string> = {
      'education': 'Образование',
      'auto': 'Автокредит',
      'general': 'Общего назначения',
      'passport': 'Паспорт РФ',
      'phone': 'По телефону',
      'license': 'Водительские права',
      'gosuslugi': 'Госуслуги',
      'primary': 'Новостройка',
      'secondary': 'Вторичное жилье',
      'parking': 'Машиноместо / Нежилое',
    };
    return map[value] || value;
  };

  /**
   * Match free-text user input to a workflow by keywords.
   */
  const handleGreetingResponse = (text: string) => {
    addUserMessage(text);
    setWaitingForInput(false);

    if (workflows.length === 0) {
      addAssistantMessage('К сожалению, нет доступных сценариев. Попробуйте позже.');
      setPhase('done');
      return;
    }

    const lower = text.toLowerCase();

    // Keyword matching against workflow names and product keys
    const keywordMap: Record<string, string[]> = {
      'кредит': ['кредит', 'credit', 'займ', 'ссуд'],
      'ипотек': ['ипотек', 'mortgage', 'жиль', 'квартир', 'дом'],
      'вклад': ['вклад', 'deposit', 'депозит', 'накопи', 'сбереж'],
      'карт': ['карт', 'card', 'кредитк'],
    };

    let matched: SyntheticWorkflowDto | null = null;

    for (const wf of workflows) {
      // Direct match by name
      if (lower.includes(wf.name.toLowerCase()) || lower.includes(wf.productKey.toLowerCase())) {
        matched = wf;
        break;
      }
      // Keyword match
      for (const [, keywords] of Object.entries(keywordMap)) {
        if (keywords.some(kw => lower.includes(kw))) {
          const wfLower = (wf.name + ' ' + wf.productKey).toLowerCase();
          if (keywords.some(kw => wfLower.includes(kw))) {
            matched = wf;
            break;
          }
        }
      }
      if (matched) break;
    }

    // If no match found, try first workflow or ask to clarify
    if (!matched) {
      if (workflows.length === 1) {
        matched = workflows[0];
      } else {
        addAssistantMessage(
          'Не совсем понял. Уточните, пожалуйста, что вас интересует: ' +
          workflows.map(w => `**${w.name}**`).join(', ') + '?'
        );
        setPhase('greeting');
        setWaitingForInput(true);
        return;
      }
    }

    addAssistantMessage(`Отлично, помогу с оформлением: **${matched.name}**!`);
    startWorkflow(matched);
  };

  const startWorkflow = async (wf: SyntheticWorkflowDto) => {
    addAssistantMessage('Буду задавать вопросы по порядку. Когда соберу все данные — заполню форму автоматически.');
    setPhase('chatting');

    try {
      const tree = await getChatWorkflowTree(wf.id);
      if (tree.length === 0) {
        addAssistantMessage('Дерево workflow пустое или нет одобренных узлов.');
        setPhase('done');
        return;
      }

      const steps = analyzeTree(tree);
      if (steps.length === 0) {
        addAssistantMessage('Не найдено вопросов для заполнения.');
        setPhase('done');
        return;
      }

      setChatSteps(steps);
      setCurrentStepIdx(0);
      // Ask first question after a short delay for UX
      setTimeout(() => askQuestion(steps, 0, {}), 500);
    } catch (err) {
      addAssistantMessage('Ошибка загрузки дерева workflow.');
      setPhase('done');
    }
  };

  /**
   * Ask the next question from the chat steps sequence.
   */
  const askQuestion = useCallback((steps: ChatStep[], idx: number, values: Record<string, string>) => {
    if (idx >= steps.length) {
      // All done — execute form filling
      executeFormFill(values, steps);
      return;
    }

    const step = steps[idx];

    // Skip navigation actions — auto-execute them
    if (step.type === 'action' && step.isNavigation) {
      addAssistantMessage(`Переход: "${step.label}"...`);
      chatSubmit(step.label, values).catch(() => {});
      // Auto-advance — update currentStepIdx so handleAnswer stays in sync
      const nextIdx = idx + 1;
      setCurrentStepIdx(nextIdx);
      setTimeout(() => askQuestion(steps, nextIdx, values), 300);
      return;
    }

    // Sync currentStepIdx to the actual question index.
    // This is critical after auto-skipping navigation steps above,
    // so handleAnswer processes the correct step when the user responds.
    setCurrentStepIdx(idx);

    // Build question text
    let questionText = '';
    if (step.type === 'branch') {
      questionText = `Выберите **${step.label}**:`;
    } else if (step.type === 'checkbox') {
      questionText = `${step.label} — согласны? (да/нет)`;
    } else {
      questionText = `Укажите **${step.label}**:`;
    }

    addAssistantMessage(questionText);
    setWaitingForInput(true);

    if (step.type === 'select' || step.type === 'branch') {
      setCurrentOptions(step.options || null);
      if (step.type === 'branch') {
        setCurrentBranchChildren(step.branchChildren || null);
      }
    } else {
      setCurrentOptions(null);
      setCurrentBranchChildren(null);
    }
  }, []);

  /**
   * Handle user's answer to current question.
   */
  const handleAnswer = useCallback((value: string) => {
    if (currentStepIdx >= chatSteps.length) return;

    const step = chatSteps[currentStepIdx];
    addUserMessage(value);
    setWaitingForInput(false);
    setCurrentOptions(null);

    const newValues = { ...collectedValues };
    let stepsToUse = chatSteps;

    if (step.type === 'branch' && currentBranchChildren) {
      // Find the selected branch child
      const selectedChild = currentBranchChildren.find(c =>
        c.branchCondition === value || c.id === value
      );

      if (selectedChild) {
        // Store the branch variable
        if (step.variableName) {
          newValues[step.variableName] = selectedChild.branchCondition || value;
        }

        // Expand the selected branch: analyze its subtree and insert into chatSteps
        const branchSteps = analyzeTree([selectedChild]);
        const newSteps = [...chatSteps];
        newSteps.splice(currentStepIdx + 1, 0, ...branchSteps);
        setChatSteps(newSteps);
        stepsToUse = newSteps; // Use updated steps for askQuestion
      }
    } else if (step.type === 'checkbox') {
      const boolVal = value.toLowerCase() === 'да' || value.toLowerCase() === 'yes' ? 'on' : '';
      if (step.variableName) newValues[step.variableName] = boolVal;
    } else {
      if (step.variableName) newValues[step.variableName] = value;
    }

    setCollectedValues(newValues);
    setCurrentBranchChildren(null);

    const nextIdx = currentStepIdx + 1;
    setCurrentStepIdx(nextIdx);

    // Ask next question (using stepsToUse which includes any branch expansions)
    setTimeout(() => askQuestion(stepsToUse, nextIdx, newValues), 300);
  }, [currentStepIdx, chatSteps, collectedValues, currentBranchChildren, analyzeTree, addUserMessage]);

  /**
   * Execute form filling — use DOM manipulation to fill all collected values.
   */
  const executeFormFill = async (values: Record<string, string>, steps: ChatStep[]) => {
    setPhase('executing');

    // Build summary of collected data for user validation
    const summaryLines: string[] = [];
    const fillActions: { name: string; label: string; value: string; cssSelector?: string; targetText?: string; elementTag?: string }[] = [];

    for (const step of steps) {
      if (step.variableName && values[step.variableName]) {
        const displayValue = values[step.variableName];
        summaryLines.push(`${step.label}: ${displayValue}`);
        fillActions.push({
          name: step.variableName,
          label: step.label,
          value: displayValue,
          cssSelector: step.node.cssSelector || undefined,
          targetText: step.node.targetText || undefined,
          elementTag: step.node.elementTag || undefined,
        });
      }
    }

    // Show summary
    addAssistantMessage(`Собранные данные:\n${summaryLines.map(l => `  ${l}`).join('\n')}`);
    addAssistantMessage('Заполняю форму...');

    // Execute DOM fills
    for (const action of fillActions) {
      try {
        let el: HTMLElement | null = null;

        if (action.cssSelector) {
          el = document.querySelector(action.cssSelector) as HTMLElement;
        }
        if (!el && action.name) {
          el = document.querySelector(`[name="${action.name}"]`) as HTMLElement;
        }

        if (el) {
          if (el.tagName === 'SELECT') {
            const selectEl = el as HTMLSelectElement;
            const nativeSetter = Object.getOwnPropertyDescriptor(
              window.HTMLSelectElement.prototype, 'value'
            )?.set;
            if (nativeSetter) nativeSetter.call(selectEl, action.value);
            else selectEl.value = action.value;
            selectEl.dispatchEvent(new Event('input', { bubbles: true }));
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          } else if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'checkbox') {
            const cb = el as HTMLInputElement;
            if (action.value === 'on' && !cb.checked) {
              cb.click();
            }
          } else {
            const inputEl = el as HTMLInputElement | HTMLTextAreaElement;
            const nativeSetter = Object.getOwnPropertyDescriptor(
              el.tagName === 'TEXTAREA'
                ? window.HTMLTextAreaElement.prototype
                : window.HTMLInputElement.prototype,
              'value'
            )?.set;
            if (nativeSetter) nativeSetter.call(inputEl, action.value);
            else inputEl.value = action.value;
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            inputEl.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
      } catch (err) {
        console.warn(`[ChatPanel] Failed to fill ${action.name}:`, err);
      }
    }

    // Auto-submit: find and click the submit/next button on the page
    await chatSubmit('chat_complete', values).catch(() => {});
    tryAutoSubmit();

    addAssistantMessage('Готово! Форма заполнена и отправлена.');
    setPhase('done');
  };

  /**
   * Find and click the submit/navigation button on the current page.
   * Looks for buttons with common submit-like text.
   */
  const tryAutoSubmit = () => {
    const submitTexts = ['продолжить', 'далее', 'завершить', 'оформить', 'отправить', 'submit'];
    const buttons = document.querySelectorAll('button, [type="submit"], [role="button"]');
    for (const btn of Array.from(buttons)) {
      const text = (btn.textContent || '').toLowerCase().trim();
      if (submitTexts.some(t => text.includes(t))) {
        (btn as HTMLElement).click();
        console.log(`[ChatPanel] Auto-clicked submit button: "${btn.textContent?.trim()}"`);
        return;
      }
    }
    console.log('[ChatPanel] No submit button found for auto-submit');
  };

  const handleSendMessage = () => {
    if (!inputValue.trim()) return;
    const text = inputValue.trim();
    setInputValue('');

    if (phase === 'greeting') {
      handleGreetingResponse(text);
      return;
    }

    handleAnswer(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSendMessage();
  };

  const handleSelectOption = (value: string, label: string) => {
    setInputValue('');
    addUserMessage(label);
    setWaitingForInput(false);
    setCurrentOptions(null);

    const step = chatSteps[currentStepIdx];
    const newValues = { ...collectedValues };
    let stepsToUse = chatSteps;

    if (step?.type === 'branch' && currentBranchChildren) {
      const selectedChild = currentBranchChildren.find(c =>
        c.branchCondition === value || c.id === value
      );
      if (selectedChild) {
        if (step.variableName) {
          newValues[step.variableName] = selectedChild.branchCondition || value;
        }
        const branchSteps = analyzeTree([selectedChild]);
        const newSteps = [...chatSteps];
        newSteps.splice(currentStepIdx + 1, 0, ...branchSteps);
        setChatSteps(newSteps);
        stepsToUse = newSteps;
      }
    } else {
      if (step?.variableName) newValues[step.variableName] = value;
    }

    setCollectedValues(newValues);
    setCurrentBranchChildren(null);

    const nextIdx = currentStepIdx + 1;
    setCurrentStepIdx(nextIdx);
    setTimeout(() => askQuestion(stepsToUse, nextIdx, newValues), 300);
  };

  const handleWorkflowSelect = (wf: SyntheticWorkflowDto) => {
    addUserMessage(wf.name);
    startWorkflow(wf);
  };

  return (
    <div style={styles.overlay}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <span style={styles.headerTitle}>Chat Mode</span>
          <span style={styles.headerBadge}>a2a</span>
          <button onClick={onClose} style={styles.closeBtn}>×</button>
        </div>

        {/* Messages */}
        <div style={styles.messages}>
          {messages.map(msg => (
            <div key={msg.id} style={msg.role === 'assistant' ? styles.msgAssistant : styles.msgUser}>
              <div style={msg.role === 'assistant' ? styles.bubbleAssistant : styles.bubbleUser}>
                {msg.text.split('**').map((part, i) =>
                  i % 2 === 1 ? <strong key={i}>{part}</strong> : <span key={i}>{part}</span>
                )}
              </div>
            </div>
          ))}

          {/* Workflow selection */}
          {phase === 'select_workflow' && (
            <div style={styles.optionsContainer}>
              {workflows.map(wf => (
                <button key={wf.id} onClick={() => handleWorkflowSelect(wf)} style={styles.optionBtn}>
                  {wf.name}
                </button>
              ))}
            </div>
          )}

          {/* Select options for current question */}
          {waitingForInput && currentOptions && currentOptions.length > 0 && (
            <div style={styles.optionsContainer}>
              {currentOptions.map((opt, i) => (
                <button key={i} onClick={() => handleSelectOption(opt.value, opt.text)} style={styles.optionBtn}>
                  {opt.text}
                </button>
              ))}
            </div>
          )}

          {/* Executing indicator */}
          {phase === 'executing' && (
            <div style={styles.executingIndicator}>
              <span style={styles.spinner} />
              Заполняю форму...
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div style={styles.inputArea}>
          <input
            ref={inputRef}
            type={getInputType()}
            placeholder={getPlaceholder()}
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            style={styles.input}
            disabled={!waitingForInput || (currentOptions !== null && currentOptions.length > 0)}
          />
          <button
            onClick={handleSendMessage}
            style={{
              ...styles.sendBtn,
              ...((!waitingForInput || !inputValue.trim()) ? styles.sendBtnDisabled : {}),
            }}
            disabled={!waitingForInput || !inputValue.trim()}
          >
            →
          </button>
        </div>
      </div>
    </div>
  );

  function getInputType(): string {
    if (phase === 'greeting') return 'text';
    if (currentStepIdx >= chatSteps.length) return 'text';
    const step = chatSteps[currentStepIdx];
    if (!step) return 'text';
    if (step.fieldType === 'date') return 'date';
    if (step.fieldType === 'email') return 'email';
    if (step.fieldType === 'tel') return 'tel';
    if (step.fieldType === 'number') return 'number';
    return 'text';
  }

  function getPlaceholder(): string {
    if (!waitingForInput) return 'Ожидание...';
    if (phase === 'greeting') return 'Например: хочу оформить кредит...';
    if (currentStepIdx >= chatSteps.length) return 'Введите ответ...';
    const step = chatSteps[currentStepIdx];
    if (step?.placeholder) return step.placeholder;
    return 'Введите ответ...';
  }
};

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    zIndex: 1000001,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  container: {
    width: 480,
    maxHeight: '85vh',
    backgroundColor: '#fff',
    borderRadius: 16,
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '14px 20px',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: '#fff',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: 700,
    flex: 1,
  },
  headerBadge: {
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.25)',
    textTransform: 'uppercase' as const,
    letterSpacing: 1,
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: '#fff',
    fontSize: 24,
    cursor: 'pointer',
    padding: '0 4px',
    lineHeight: 1,
  },
  messages: {
    flex: 1,
    overflowY: 'auto',
    padding: '16px 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    minHeight: 300,
    maxHeight: 'calc(85vh - 130px)',
    backgroundColor: '#f8f9fa',
  },
  msgAssistant: {
    display: 'flex',
    justifyContent: 'flex-start',
  },
  msgUser: {
    display: 'flex',
    justifyContent: 'flex-end',
  },
  bubbleAssistant: {
    maxWidth: '80%',
    padding: '10px 14px',
    borderRadius: '16px 16px 16px 4px',
    backgroundColor: '#fff',
    color: '#333',
    fontSize: 14,
    lineHeight: 1.5,
    boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
  },
  bubbleUser: {
    maxWidth: '80%',
    padding: '10px 14px',
    borderRadius: '16px 16px 4px 16px',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: '#fff',
    fontSize: 14,
    lineHeight: 1.5,
  },
  optionsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    paddingLeft: 8,
  },
  optionBtn: {
    padding: '10px 16px',
    border: '1px solid #e0e0e0',
    borderRadius: 12,
    background: '#fff',
    color: '#333',
    fontSize: 14,
    cursor: 'pointer',
    textAlign: 'left' as const,
    transition: 'all 0.15s',
  },
  executingIndicator: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '10px 14px',
    borderRadius: 12,
    backgroundColor: '#e8f5e9',
    color: '#2e7d32',
    fontSize: 14,
  },
  spinner: {
    width: 14,
    height: 14,
    border: '2px solid #c8e6c9',
    borderTop: '2px solid #4CAF50',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
    display: 'inline-block',
  },
  inputArea: {
    display: 'flex',
    gap: 8,
    padding: '12px 16px',
    borderTop: '1px solid #e0e0e0',
    backgroundColor: '#fff',
  },
  input: {
    flex: 1,
    padding: '10px 14px',
    border: '1px solid #ddd',
    borderRadius: 12,
    fontSize: 14,
    outline: 'none',
  },
  sendBtn: {
    width: 44,
    height: 44,
    border: 'none',
    borderRadius: 12,
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: '#fff',
    fontSize: 20,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
    cursor: 'not-allowed',
  },
};
