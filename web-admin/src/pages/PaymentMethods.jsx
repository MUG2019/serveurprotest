import CRUDPage from './CRUDPage';
import { paymentMethodsAPI } from '../api/restaurant';

const columns = [
  { key: 'name', label: 'Nom' },
  { key: 'type', label: 'Type', render: (v) => ({ cash: 'Espèces', card: 'Carte', mobile: 'Mobile', other: 'Autre' }[v] || v) },
  { key: 'is_active', label: 'Actif', render: (v) => v ? 'Oui' : 'Non' },
];

const renderForm = (item) => (
  <>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
      <input name="name" defaultValue={item?.name} required className="w-full px-3 py-2 border border-gray-300 rounded-md" />
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
      <select name="type" defaultValue={item?.type || 'cash'} className="w-full px-3 py-2 border border-gray-300 rounded-md">
        <option value="cash">Espèces</option>
        <option value="card">Carte</option>
        <option value="mobile">Mobile</option>
        <option value="other">Autre</option>
      </select>
    </div>
  </>
);

export default function PaymentMethods() {
  return <CRUDPage title="Moyens de paiement" queryKey="payment-methods" api={paymentMethodsAPI} columns={columns} renderForm={renderForm} />;
}
