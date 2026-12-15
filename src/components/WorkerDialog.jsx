import { useState } from 'react';
import Dialog from './Dialog.jsx';

// Add (worker = null) or edit a worker, inside a project.
// When adding, `others` (workers of other projects) can be attached instead of creating a new worker.
export default function WorkerDialog({ worker, others = [], projectName, onClose }) {
  const [existing, setExisting] = useState('');
  const close = (action, dialog) => onClose(action, dialog.querySelector('#workerName')?.value.trim() || '',
                                            Number(dialog.querySelector('#workerRate')?.value) || 0, existing);
  return <Dialog onClose={close}>
    <h2>{worker ? worker.name : 'Ajouter une personne'}</h2>
    {!worker && others.length > 0 && <>
      <label htmlFor="existingWorker">Personne</label>
      <select id="existingWorker" value={existing} onChange={e => setExisting(e.target.value)}>
        <option value="">Nouvelle personne</option>
        {others.map(w => <option key={w.id} value={w.id}>{w.name} (déjà sur un autre projet)</option>)}
      </select>
    </>}
    {!existing && <>
      <label htmlFor="workerName">Nom</label><input id="workerName" required defaultValue={worker ? worker.name : ''} />
      <label htmlFor="workerRate">Salaire journalier (MAD)</label>
      <input id="workerRate" type="number" inputMode="decimal" min="0" step="any" defaultValue={worker && worker.rate ? worker.rate : ''} />
    </>}
    <div className="actions">
      <button className="primary" value="save">{worker ? 'Enregistrer' : `Ajouter au projet « ${projectName} »`}</button>
      {worker && <button className="ghost" value="payWeek">Marquer toute la semaine payée</button>}
      {worker && <button className="ghost" value="detach" formNoValidate>Retirer de ce projet</button>}
      {worker && <button className="ghost danger" value="delete" formNoValidate>Supprimer cette personne</button>}
      <button className="ghost" value="cancel" formNoValidate>Annuler</button>
    </div>
  </Dialog>;
}
