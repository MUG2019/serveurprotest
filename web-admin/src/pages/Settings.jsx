import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getSettings, updateSettings } from '../api/restaurant';
import { Settings as SettingsIcon, Save, X, Clock, Globe, Phone, Mail, MapPin, DollarSign } from 'lucide-react';
import toast from 'react-hot-toast';

const DAYS = [
  { key: 'monday', label: 'Lundi' },
  { key: 'tuesday', label: 'Mardi' },
  { key: 'wednesday', label: 'Mercredi' },
  { key: 'thursday', label: 'Jeudi' },
  { key: 'friday', label: 'Vendredi' },
  { key: 'saturday', label: 'Samedi' },
  { key: 'sunday', label: 'Dimanche' },
];

export default function Settings() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings', selectedRestaurant],
    queryFn: () => getSettings(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const mutation = useMutation({
    mutationFn: (data) => updateSettings(selectedRestaurant, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success('Parametres mis a jour');
      setEditing(false);
    },
    onError: () => toast.error('Erreur lors de la mise a jour'),
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Selectionnez un restaurant</p>;

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  const s = settings || {};
  const hours = s.opening_hours || {};

  const handleSubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};

    // Basic fields
    ['restaurant_name', 'address', 'phone', 'email', 'currency', 'website', 'description'].forEach(key => {
      data[key] = fd.get(key) || '';
    });
    data.tax_rate = Number(fd.get('tax_rate')) || 0;

    // Opening hours
    const opening_hours = {};
    DAYS.forEach(day => {
      const open = fd.get(`${day.key}_open`) || '';
      const close = fd.get(`${day.key}_close`) || '';
      const closed = fd.has(`${day.key}_closed`);
      opening_hours[day.key] = { open, close, closed };
    });
    data.opening_hours = JSON.stringify(opening_hours);

    mutation.mutate(data);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Parametres du restaurant</h1>
        {!editing ? (
          <button
            onClick={() => setEditing(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
          >
            <SettingsIcon className="w-4 h-4" /> Modifier
          </button>
        ) : (
          <button
            onClick={() => setEditing(false)}
            className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg hover:bg-gray-200"
          >
            <X className="w-4 h-4" /> Annuler
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        {/* General info */}
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <SettingsIcon className="w-5 h-5 text-indigo-600" />
            Informations generales
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { name: 'restaurant_name', label: 'Nom du restaurant', value: s.restaurant_name, icon: SettingsIcon },
              { name: 'address', label: 'Adresse', value: s.address, icon: MapPin },
              { name: 'phone', label: 'Telephone', value: s.phone, icon: Phone },
              { name: 'email', label: 'Email', value: s.email, type: 'email', icon: Mail },
              { name: 'website', label: 'Site web', value: s.website, type: 'url', icon: Globe, placeholder: 'https://...' },
              { name: 'currency', label: 'Devise', value: s.currency || 'GNF', icon: DollarSign },
              { name: 'tax_rate', label: 'Taux de taxe (%)', value: s.tax_rate || 0, type: 'number', icon: DollarSign },
            ].map(f => {
              const Icon = f.icon;
              return (
                <div key={f.name}>
                  <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-1.5">
                    <Icon className="w-4 h-4 text-gray-400" />
                    {f.label}
                  </label>
                  <input
                    name={f.name}
                    type={f.type || 'text'}
                    defaultValue={f.value}
                    placeholder={f.placeholder}
                    disabled={!editing}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg disabled:bg-gray-50 disabled:text-gray-500 focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              );
            })}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                name="description"
                defaultValue={s.description}
                rows={3}
                disabled={!editing}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg disabled:bg-gray-50 disabled:text-gray-500 focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Opening hours */}
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-600" />
            Horaires d'ouverture
          </h2>
          <div className="space-y-3">
            {DAYS.map(day => {
              const dayHours = hours[day.key] || {};
              return (
                <div key={day.key} className="flex items-center gap-4 p-3 bg-gray-50 rounded-lg">
                  <span className="w-24 font-medium text-gray-700">{day.label}</span>
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      name={`${day.key}_open`}
                      type="time"
                      defaultValue={dayHours.open || '08:00'}
                      disabled={!editing || dayHours.closed}
                      className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100 disabled:text-gray-400 focus:ring-2 focus:ring-indigo-500"
                    />
                    <span className="text-gray-400">-</span>
                    <input
                      name={`${day.key}_close`}
                      type="time"
                      defaultValue={dayHours.close || '22:00'}
                      disabled={!editing || dayHours.closed}
                      className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100 disabled:text-gray-400 focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-sm text-gray-500">
                    <input
                      name={`${day.key}_closed`}
                      type="checkbox"
                      defaultChecked={dayHours.closed}
                      disabled={!editing}
                      value="1"
                    />
                    Ferme
                  </label>
                </div>
              );
            })}
          </div>
        </div>

        {/* Save button */}
        {editing && (
          <div className="flex justify-end">
            <button
              type="submit"
              className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              <Save className="w-4 h-4" /> Enregistrer
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
