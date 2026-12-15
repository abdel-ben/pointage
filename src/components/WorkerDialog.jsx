import Dialog from './Dialog.jsx';

// Add (worker = null) or edit a worker.
export default function WorkerDialog({ worker, onClose }) {
  const close = (action, dialog) => onClose(action, dialog.querySelector('#workerName').value.trim(),
                                            Number(dialog.querySelector('#workerRate').value) || 0);
  return <Dialog onClose={close}>
    <h2>{worker ? worker.name : 'Nouvelle personne'}</h2>
    <label htmlFor="workerName">Nom</label><input id="workerName" required defaultValue={worker ? worker.name : ''} />
    <label htmlFor="workerRate">Salaire journalier (MAD)</label>
    <input id="workerRate" type="number" inputMode="decimal" min="0" step="any" defaultValue={worker && worker.rate ? worker.rate : ''} />
    <div className="actions">
      <button className="primary" value="save">Enregistrer</button>
      {worker && <button className="ghost" value="payWeek">Marquer toute la semaine payée</button>}
      {worker && <button className="ghost danger" value="delete" formNoValidate>Supprimer cette personne</button>}
      <button className="ghost" value="cancel" formNoValidate>Annuler</button>
    </div>
  </Dialog>;
}
