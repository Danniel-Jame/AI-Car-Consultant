/**
 * One copilot conversation for the whole public site. The floating dialog
 * and the full-page chat (/chat) are two views of the same state, so a
 * message sent in one is visible in the other and nothing is sent twice.
 */
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useCopilot } from './useCopilot';

type Copilot = ReturnType<typeof useCopilot>;

const CopilotContext = createContext<Copilot | null>(null);

export function CopilotProvider({ children }: { children: ReactNode }) {
  const copilot = useCopilot();

  // Page buttons ("Hỏi AI về xe này") dispatch p088:ask-ai with a prompt.
  useEffect(() => {
    const handleAskAi = (e: Event) => {
      const prompt = (e as CustomEvent<{ prompt?: string }>).detail?.prompt;
      if (!prompt) return;
      if (window.location.pathname !== '/chat') copilot.open();
      void copilot.send(prompt);
    };
    window.addEventListener('p088:ask-ai', handleAskAi);
    return () => window.removeEventListener('p088:ask-ai', handleAskAi);
  }, [copilot]);

  return <CopilotContext.Provider value={copilot}>{children}</CopilotContext.Provider>;
}

export function useCopilotContext(): Copilot {
  const copilot = useContext(CopilotContext);
  if (!copilot) throw new Error('useCopilotContext must be used inside <CopilotProvider>');
  return copilot;
}
