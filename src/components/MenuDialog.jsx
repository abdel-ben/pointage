import Dialog from './Dialog.jsx';

export default function MenuDialog({ canInstall, onClose }) {
  return <Dialog onClose={onClose}>
    <h2>Menu</h2>
    <div className="actions">
      {canInstall && <button className="ghost" value="install">Installer l'application</button>}
      <button className="ghost" value="csv">Exporter la semaine (CSV)</button>
      <button className="ghost" value="backup">Sauvegarder toutes les données (fichier)</button>
      <button className="ghost" value="today">Revenir à aujourd'hui</button>
      <button className="ghost danger" value="logout">Se déconnecter</button>
      <button className="ghost" value="cancel">Fermer</button>
    </div>
  </Dialog>;
}
