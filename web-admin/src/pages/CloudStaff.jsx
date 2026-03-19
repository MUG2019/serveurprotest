import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import DataTable from '../components/DataTable';
import FormModal from '../components/FormModal';
import PageHeader from '../components/PageHeader';
import toast from 'react-hot-toast';
import { cloudStaffAPI } from '../api/restaurant';

const ROLES = [
  { value: 'server', label: 'Serveur' },
  { value: 'kitchen', label: 'Cuisine' },
  { value: 'cashier', label: 'Caissier' },
  { value: 'stock_manager', label: 'Gestionnaire Stock' },
  { value: 'manager', label: 'Manager' },
];

const columns = [
  { key: 'username', label: 'Identifiant' },
  { key: 'name', label: 'Nom' },
  {
    key: 'role',
    label: 'Rôle',
    render: (v) => {
      const role = ROLES.find((r) => r.value === v);
      return role ? role.label : v;
    },
  },
  {
    key: 'is_active',
    label: 'Actif',
    render: (v) => (
      <span className={`px-2 py-1 text-xs rounded-full ${v ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
        {v ? 'Oui' : 'Non'}
      </span>
    ),
  },
  {
    key: 'last_login',
    label: 'Dernière connexion',
    render: (v) => (v ? new Date(v).toLocaleString('fr-FR') : '-'),
  },
];

const renderForm = (item) => (
  <>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Identifiant *</label>
      <input
        name="username"
        defaultValue={item?.username}
        required
        minLength={3}
        placeholder="ex: jean.dupont"
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />
      <p className="text-xs text-gray-500 mt-1">Minimum 3 caractères</p>
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Nom complet *</label>
      <input
        name="name"
        defaultValue={item?.name}
        required
        placeholder="ex: Jean Dupont"
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {item ? 'Nouveau mot de passe (laisser vide pour ne pas changer)' : 'Mot de passe *'}
      </label>
      <input
        name="password"
        type="password"
        required={!item}
        minLength={4}
        placeholder={item ? '••••••••' : 'Minimum 4 caractères'}
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />
      {!item && <p className="text-xs text-gray-500 mt-1">Minimum 4 caractères</p>}
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Rôle *</label>
      <select
        name="role"
        defaultValue={item?.role || 'server'}
        required
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {ROLES.map((role) => (
          <option key={role.value} value={role.value}>
            {role.label}
          </option>
        ))}
      </select>
    </div>
    {item && (
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Statut</label>
        <select
          name="is_active"
          defaultValue={item?.is_active ? '1' : '0'}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="1">Actif</option>
          <option value="0">Inactif</option>
        </select>
      </div>
    )}
  </>
);

export default function CloudStaff() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['cloudStaff', selectedRestaurant],
    queryFn: () => cloudStaffAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: licenseInfo, isLoading: licenseLoading } = useQuery({
    queryKey: ['cloudLicenseInfo', selectedRestaurant],
    queryFn: () => cloudStaffAPI.getLicenseInfo(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const createMut = useMutation({
    mutationFn: (d) => cloudStaffAPI.create(selectedRestaurant, d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cloudStaff'] });
      queryClient.invalidateQueries({ queryKey: ['cloudLicenseInfo'] });
      toast.success('Utilisateur créé avec succès');
      closeModal();
    },
    onError: (e) => toast.error(e.response?.data?.error || 'Erreur lors de la création'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...d }) => cloudStaffAPI.update(selectedRestaurant, id, d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cloudStaff'] });
      toast.success('Utilisateur modifié avec succès');
      closeModal();
    },
    onError: (e) => toast.error(e.response?.data?.error || 'Erreur lors de la modification'),
  });

  const deleteMut = useMutation({
    mutationFn: (item) => cloudStaffAPI.remove(selectedRestaurant, item.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cloudStaff'] });
      queryClient.invalidateQueries({ queryKey: ['cloudLicenseInfo'] });
      toast.success('Utilisateur supprimé');
    },
    onError: (e) => toast.error(e.response?.data?.error || 'Erreur lors de la suppression'),
  });

  const closeModal = () => {
    setModalOpen(false);
    setEditItem(null);
  };

  const handleSubmit = (formData) => {
    // Convertir is_active en nombre
    if (formData.is_active !== undefined) {
      formData.is_active = Number(formData.is_active);
    }

    // Ne pas envoyer un mot de passe vide
    if (!formData.password) {
      delete formData.password;
    }

    if (editItem) {
      updateMut.mutate({ id: editItem.id, ...formData });
    } else {
      createMut.mutate(formData);
    }
  };

  const handleDelete = (item) => {
    if (confirm(`Supprimer l'utilisateur "${item.name}" ?`)) {
      deleteMut.mutate(item);
    }
  };

  if (!selectedRestaurant) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Sélectionnez un restaurant pour gérer le personnel cloud</p>
      </div>
    );
  }

  // Vérifier si la limite d'utilisateurs est atteinte
  const maxUsers = licenseInfo?.max_users || 999;
  const currentUsers = (licenseInfo?.currentUsers || 0) + 1; // +1 pour l'admin
  const isLimitReached = currentUsers >= maxUsers;

  const handleAddClick = () => {
    if (isLimitReached) {
      toast.error(`Limite d'utilisateurs atteinte (${maxUsers}). Contactez votre fournisseur pour augmenter votre abonnement.`);
      return;
    }
    setEditItem(null);
    setModalOpen(true);
  };

  return (
    <div>
      <PageHeader
        title="Personnel Cloud"
        onAdd={handleAddClick}
      />

      {/* Info licence */}
      {licenseInfo && (
        <div className={`mb-6 rounded-lg p-4 border ${isLimitReached ? 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200' : 'bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-100'}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className={`text-sm font-medium ${isLimitReached ? 'text-amber-900' : 'text-indigo-900'}`}>
                Mode Cloud {isLimitReached && '- Limite atteinte'}
              </h3>
              <p className={`text-xs mt-1 ${isLimitReached ? 'text-amber-700' : 'text-indigo-700'}`}>
                Clé de licence: <code className={`px-2 py-0.5 rounded ${isLimitReached ? 'bg-amber-100' : 'bg-indigo-100'}`}>{licenseInfo.license_key}</code>
              </p>
            </div>
            <div className="flex gap-4 text-center">
              <div className="bg-white rounded-lg px-4 py-2 shadow-sm">
                <div className={`text-2xl font-bold ${isLimitReached ? 'text-amber-600' : 'text-indigo-600'}`}>{currentUsers}</div>
                <div className="text-xs text-gray-500">Utilisateurs</div>
              </div>
              <div className="bg-white rounded-lg px-4 py-2 shadow-sm">
                <div className="text-2xl font-bold text-gray-600">{maxUsers >= 999 ? '∞' : maxUsers}</div>
                <div className="text-xs text-gray-500">Maximum</div>
              </div>
              <div className="bg-white rounded-lg px-4 py-2 shadow-sm">
                <div className={`text-sm font-medium px-2 py-1 rounded ${licenseInfo.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                  {licenseInfo.status === 'active' ? 'Active' : licenseInfo.status}
                </div>
                <div className="text-xs text-gray-500 mt-1">Licence</div>
              </div>
            </div>
          </div>

          {isLimitReached ? (
            <div className="mt-3 p-3 bg-amber-100 rounded-lg border border-amber-200">
              <p className="text-sm text-amber-800">
                <strong>⚠️ Limite atteinte:</strong> Vous avez atteint le nombre maximum d'utilisateurs ({maxUsers}).
                Pour ajouter plus d'utilisateurs, veuillez contacter votre fournisseur pour augmenter votre abonnement.
              </p>
            </div>
          ) : (
            <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <p className="text-xs text-blue-700">
                <strong>Info:</strong> Ces utilisateurs peuvent se connecter directement à l'application mobile en mode cloud,
                sans avoir besoin du serveur local. Ils utilisent leur identifiant et mot de passe pour accéder au système.
              </p>
            </div>
          )}
        </div>
      )}

      {licenseLoading && (
        <div className="mb-6 bg-gray-50 rounded-lg p-4 animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4 mb-2"></div>
          <div className="h-3 bg-gray-200 rounded w-1/3"></div>
        </div>
      )}

      {!licenseInfo && !licenseLoading && (
        <div className="mb-6 bg-amber-50 rounded-lg p-4 border border-amber-200">
          <p className="text-amber-800 text-sm">
            <strong>Attention:</strong> Aucune licence active trouvée pour ce restaurant.
            Le mode cloud nécessite une licence active.
          </p>
        </div>
      )}

      <DataTable
        columns={columns}
        data={data || []}
        loading={isLoading}
        onEdit={(item) => {
          setEditItem(item);
          setModalOpen(true);
        }}
        onDelete={handleDelete}
        emptyMessage="Aucun utilisateur cloud. Ajoutez des membres du personnel pour qu'ils puissent se connecter en mode cloud."
      />

      <FormModal
        title={editItem ? 'Modifier l\'utilisateur' : 'Ajouter un utilisateur'}
        isOpen={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmit}
      >
        {renderForm(editItem)}
      </FormModal>
    </div>
  );
}
