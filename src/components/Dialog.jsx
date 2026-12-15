import { useEffect, useRef } from 'react';

// Native <dialog>, opened as soon as it is rendered. The buttons of the <form method="dialog"> have a "value":
// on close, onClose receives that value ('' when closed with Escape).
export default function Dialog({ onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; d.returnValue = ''; d.showModal(); }, []);
  return <dialog ref={ref} onClose={() => onClose(ref.current.returnValue, ref.current)}>
    <form method="dialog">{children}</form>
  </dialog>;
}
