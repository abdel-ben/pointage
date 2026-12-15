import { formatNumber } from '../lib/logic.js';

// Amount with the currency
export const Mad = ({ n }) => <>{formatNumber(n)} <span className="cur">MAD</span></>;

export const Totals = ({ t }) => <div className="sums">
  <div><small>Dû ({formatNumber(t.days)} j)</small><b><Mad n={t.owed} /></b></div>
  <div><small>Payé</small><b><Mad n={t.paid} /></b></div>
  <div><small>Reste</small><b className={t.remaining > 0 ? 'due' : ''}><Mad n={t.remaining} /></b></div>
</div>;
