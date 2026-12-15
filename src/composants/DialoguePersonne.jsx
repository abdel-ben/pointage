import Dialogue from './Dialogue.jsx';

// Ajout (person = null) ou modification d'une personne.
export default function DialoguePersonne({ person, onClose }) {
  const close = (action, dlg) => onClose(action, dlg.querySelector('#pName').value.trim(), Number(dlg.querySelector('#pRate').value) || 0);
  return <Dialogue onClose={close}>
    <h2>{person ? person.name : 'Nouvelle personne'}</h2>
    <label htmlFor="pName">Nom</label><input id="pName" required defaultValue={person ? person.name : ''} />
    <label htmlFor="pRate">Salaire journalier (MAD)</label>
    <input id="pRate" type="number" inputMode="decimal" min="0" step="any" defaultValue={person && person.rate ? person.rate : ''} />
    <div className="actions">
      <button className="primary" value="save">Enregistrer</button>
      {person && <button className="ghost" value="paywk">Marquer toute la semaine payée</button>}
      {person && <button className="ghost danger" value="del" formNoValidate>Supprimer cette personne</button>}
      <button className="ghost" value="cancel" formNoValidate>Annuler</button>
    </div>
  </Dialogue>;
}
