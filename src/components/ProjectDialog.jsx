import Dialog from './Dialog.jsx';

// New project (building site): just a name. `first` = no project yet, explain why one is needed.
export default function ProjectDialog({ first, onClose }) {
  const close = (action, dialog) => onClose(action, dialog.querySelector('#projectName').value.trim());
  return <Dialog onClose={close}>
    <h2>Nouveau projet</h2>
    {first && <p className="hint">Les pointages sont rangés par projet (chantier). Créez le premier pour commencer.</p>}
    <label htmlFor="projectName">Nom du projet</label><input id="projectName" required placeholder="ex. Villa Benali" />
    <div className="actions">
      <button className="primary" value="save">Créer</button>
      <button className="ghost" value="cancel" formNoValidate>Annuler</button>
    </div>
  </Dialog>;
}
