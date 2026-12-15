import { num } from '../lib/logique.js';

// Montant avec la devise
export const Mad = ({ n }) => <>{num(n)} <span className="cur">MAD</span></>;

export const Sommes = ({ t }) => <div className="sums">
  <div><small>Dû ({num(t.jours)} j)</small><b><Mad n={t.du} /></b></div>
  <div><small>Payé</small><b><Mad n={t.paye} /></b></div>
  <div><small>Reste</small><b className={t.reste > 0 ? 'due' : ''}><Mad n={t.reste} /></b></div>
</div>;
