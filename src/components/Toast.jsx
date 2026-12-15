import { useCallback, useEffect, useState } from 'react';

// Short message at the bottom of the screen, 1.6 s.
export function useToast() {
  const [toast, setToast] = useState({ text: '', n: 0 });
  const show = useCallback(text => setToast(t => ({ text, n: t.n + 1 })), []);
  return [toast, show];
}

export function Toast({ toast }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!toast.n) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 1600);
    return () => clearTimeout(t);
  }, [toast]);
  return <div id="toast" className={visible ? 'show' : ''}>{toast.text}</div>;
}
