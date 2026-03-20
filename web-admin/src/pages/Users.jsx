import CRUDPage from './CRUDPage';
import PasswordInput from '../components/PasswordInput';
import { usersAPI } from '../api/restaurant';

const columns = [
  { key: 'username', label: 'Identifiant' },
  { key: 'full_name', label: 'Nom complet' },
  { key: 'role', label: 'Rôle', render: (v) => ({ admin: 'Admin', server: 'Serveur', kitchen: 'Cuisine', stock_manager: 'Gestionnaire Stock' }[v] || v) },
  { key: 'is_active', label: 'Actif', render: (v) => v ? 'Oui' : 'Non' },
];

const renderForm = (item) => (
  <>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Identifiant</label>
      <input name="username" defaultValue={item?.username} required className="w-full px-3 py-2 border border-gray-300 rounded-md" />
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Nom complet</label>
      <input name="full_name" defaultValue={item?.full_name} required className="w-full px-3 py-2 border border-gray-300 rounded-md" />
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{item ? 'Nouveau mot de passe (laisser vide pour ne pas changer)' : 'Mot de passe'}</label>
      <PasswordInput name="password" required={!item} placeholder={item ? '••••••••' : 'Mot de passe'} />
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Rôle</label>
      <select name="role" defaultValue={item?.role || 'server'} className="w-full px-3 py-2 border border-gray-300 rounded-md">
        <option value="admin">Admin</option>
        <option value="server">Serveur</option>
        <option value="kitchen">Cuisine</option>
        <option value="stock_manager">Gestionnaire Stock</option>
      </select>
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
      <input name="email" type="email" defaultValue={item?.email} className="w-full px-3 py-2 border border-gray-300 rounded-md" />
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Téléphone</label>
      <input name="phone" defaultValue={item?.phone} className="w-full px-3 py-2 border border-gray-300 rounded-md" />
    </div>
  </>
);

export default function Users() {
  return <CRUDPage title="Utilisateurs" queryKey="users" api={usersAPI} columns={columns} renderForm={renderForm} />;
}
