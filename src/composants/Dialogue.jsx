import { useEffect, useRef } from 'react';

// Fenêtre native <dialog> ouverte dès l'affichage. Les boutons du <form method="dialog"> ont une "value" :
// à la fermeture, onClose reçoit cette valeur ('' si fermée par Échap).
export default function Dialogue({ onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; d.returnValue = ''; d.showModal(); }, []);
  return <dialog ref={ref} onClose={() => onClose(ref.current.returnValue, ref.current)}>
    <form method="dialog">{children}</form>
  </dialog>;
}
