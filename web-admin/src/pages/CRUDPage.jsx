import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import DataTable from '../components/DataTable';
import FormModal from '../components/FormModal';
import PageHeader from '../components/PageHeader';
import toast from 'react-hot-toast';

/**
 * Page CRUD générique réutilisable
 * @param {Object} props
 * @param {string} props.title - Titre de la page
 * @param {string} props.queryKey - Clé react-query
 * @param {Object} props.api - Objet { getAll, create, update, remove }
 * @param {Array} props.columns - Colonnes du tableau
 * @param {Function} props.renderForm - Fonction (editItem) => JSX des champs du formulaire
 * @param {boolean} props.readOnly - Si true, pas d'ajout/edit/suppression
 */
export default function CRUDPage({ title, queryKey, api, columns, renderForm, readOnly = false }) {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: [queryKey, selectedRestaurant],
    queryFn: () => api.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const createMut = useMutation({
    mutationFn: (d) => api.create(selectedRestaurant, d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [queryKey] });
      toast.success('Créé avec succès');
      closeModal();
    },
    onError: (e) => toast.error(e.response?.data?.error || 'Erreur'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...d }) => api.update(selectedRestaurant, id, d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [queryKey] });
      toast.success('Modifié avec succès');
      closeModal();
    },
    onError: (e) => toast.error(e.response?.data?.error || 'Erreur'),
  });

  const deleteMut = useMutation({
    mutationFn: (item) => api.remove(selectedRestaurant, item.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [queryKey] });
      toast.success('Supprimé');
    },
    onError: (e) => toast.error(e.response?.data?.error || 'Erreur'),
  });

  const closeModal = () => { setModalOpen(false); setEditItem(null); };

  const handleSubmit = (formData) => {
    // Convertir les champs numériques
    for (const key of Object.keys(formData)) {
      if (formData[key] === '') formData[key] = null;
      else if (!isNaN(formData[key]) && formData[key] !== null && key !== 'name' && key !== 'username' && key !== 'full_name' && key !== 'description' && key !== 'password' && key !== 'email' && key !== 'phone' && key !== 'address' && key !== 'supplier' && key !== 'unit' && key !== 'icon' && key !== 'color' && key !== 'website' && key !== 'opening_hours' && key !== 'notes' && key !== 'table_name') {
        formData[key] = Number(formData[key]);
      }
    }

    if (editItem) {
      updateMut.mutate({ id: editItem.id, ...formData });
    } else {
      createMut.mutate(formData);
    }
  };

  const handleDelete = (item) => {
    if (confirm(`Supprimer "${item.name || item.username || item.id}" ?`)) {
      deleteMut.mutate(item);
    }
  };

  if (!selectedRestaurant) {
    return <p className="text-gray-500">Sélectionnez un restaurant</p>;
  }

  return (
    <div>
      <PageHeader title={title} onAdd={readOnly ? null : () => { setEditItem(null); setModalOpen(true); }} />
      <DataTable
        columns={columns}
        data={data || []}
        loading={isLoading}
        onEdit={readOnly ? null : (item) => { setEditItem(item); setModalOpen(true); }}
        onDelete={readOnly ? null : handleDelete}
      />
      {!readOnly && renderForm && (
        <FormModal
          title={editItem ? `Modifier` : `Ajouter`}
          isOpen={modalOpen}
          onClose={closeModal}
          onSubmit={handleSubmit}
        >
          {renderForm(editItem)}
        </FormModal>
      )}
    </div>
  );
}
