import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'sudoku-familia-install-dismissed';

export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISS_KEY) === '1');
  const [isIosTip, setIsIosTip] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (isStandalone) return;

    const ua = navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    if (isIos) {
      setIsIosTip(true);
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (dismissed || (!deferredPrompt && !isIosTip)) return null;

  const dismiss = () => {
    setDismissed(true);
    sessionStorage.setItem(DISMISS_KEY, '1');
  };

  const install = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="install-banner" role="region" aria-label="Instalar aplicativo">
      <div>
        {deferredPrompt ? (
          <span>📲 Instale o <strong>Sudoku da Família</strong> no seu celular!</span>
        ) : (
          <span>
            📲 Para instalar no iPhone: toque em <strong>Compartilhar</strong> e{' '}
            <strong>Adicionar à Tela de Início</strong>.
          </span>
        )}
      </div>
      <div className="actions-inline">
        {deferredPrompt && (
          <button type="button" className="primary" onClick={() => void install()}>
            <Download size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            Instalar
          </button>
        )}
        <button type="button" onClick={dismiss} aria-label="Fechar aviso">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
