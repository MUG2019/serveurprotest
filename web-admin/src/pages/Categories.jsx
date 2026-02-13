import CRUDPage from './CRUDPage';
import { categoriesAPI } from '../api/restaurant';

const columns = [
  { key: 'name', label: 'Nom' },
  { key: 'icon', label: 'Icône' },
  { key: 'color', label: 'Couleur', render: (v) => (
    <span className="flex items-center gap-2">
      <span className="w-4 h-4 rounded" style={{ backgroundColor: v || '#6366F1' }}></span>
      {v}
    </span>
  )},
  { key: 'sort_order', label: 'Ordre' },
];

const renderForm = (item) => (
  <>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
      <input name="name" defaultValue={item?.name} required className="w-full px-3 py-2 border border-gray-300 rounded-md" />
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Icône</label>
      <input name="icon" defaultValue={item?.icon} className="w-full px-3 py-2 border border-gray-300 rounded-md" />
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Couleur</label>
      <input name="color" type="color" defaultValue={item?.color || '#6366F1'} className="w-16 h-10 border border-gray-300 rounded-md" />
    </div>
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Ordre</label>
      <input name="sort_order" type="number" defaultValue={item?.sort_order || 0} className="w-full px-3 py-2 border border-gray-300 rounded-md" />
    </div>
  </>
);

export default function Categories() {
  return <CRUDPage title="Catégories" queryKey="categories" api={categoriesAPI} columns={columns} renderForm={renderForm} />;
}
