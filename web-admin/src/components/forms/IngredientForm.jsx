import { useState } from 'react';

/**
 * Formulaire d'ingredient
 * @param {Object} item - Ingredient existant pour l'edition (optionnel)
 * @param {Function} onSubmit - Callback appele avec les donnees du formulaire
 * @param {Function} onCancel - Callback pour annuler
 * @param {boolean} isLoading - Etat de chargement
 */
export default function IngredientForm({ item, onSubmit, onCancel, isLoading = false }) {
  const [formData, setFormData] = useState({
    name: item?.name || '',
    unit: item?.unit || '',
    current_stock: item?.current_stock || 0,
    min_stock_level: item?.min_stock_level || 0,
    cost_per_unit: item?.cost_per_unit || 0,
    supplier: item?.supplier || '',
  });
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    if (!formData.name.trim()) e.name = 'Le nom est requis';
    if (!formData.unit.trim()) e.unit = "L'unite est requise";
    if (formData.current_stock < 0) e.current_stock = 'Le stock ne peut pas etre negatif';
    if (formData.min_stock_level < 0) e.min_stock_level = 'Le seuil ne peut pas etre negatif';
    if (formData.cost_per_unit < 0) e.cost_per_unit = 'Le cout ne peut pas etre negatif';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) {
      onSubmit(formData);
    }
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Effacer l'erreur du champ modifie
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  const inputClass = (field) => `w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors ${
    errors[field] ? 'border-red-300 bg-red-50' : 'border-gray-300'
  }`;

  // Unites communes pour les ingredients
  const commonUnits = ['kg', 'g', 'L', 'ml', 'pieces', 'carton', 'sac', 'boite'];

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Nom <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={formData.name}
          onChange={(e) => handleChange('name', e.target.value)}
          className={inputClass('name')}
          placeholder="Ex: Riz, Huile, Tomates..."
          disabled={isLoading}
        />
        {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Unite <span className="text-red-500">*</span>
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={formData.unit}
            onChange={(e) => handleChange('unit', e.target.value)}
            className={inputClass('unit')}
            placeholder="kg, L, pieces..."
            disabled={isLoading}
            list="unit-suggestions"
          />
          <datalist id="unit-suggestions">
            {commonUnits.map(unit => (
              <option key={unit} value={unit} />
            ))}
          </datalist>
        </div>
        {errors.unit && <p className="text-xs text-red-600 mt-1">{errors.unit}</p>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Stock actuel</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={formData.current_stock}
            onChange={(e) => handleChange('current_stock', parseFloat(e.target.value) || 0)}
            className={inputClass('current_stock')}
            disabled={isLoading}
          />
          {errors.current_stock && <p className="text-xs text-red-600 mt-1">{errors.current_stock}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Seuil minimum</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={formData.min_stock_level}
            onChange={(e) => handleChange('min_stock_level', parseFloat(e.target.value) || 0)}
            className={inputClass('min_stock_level')}
            disabled={isLoading}
          />
          {errors.min_stock_level && <p className="text-xs text-red-600 mt-1">{errors.min_stock_level}</p>}
          <p className="text-xs text-gray-500 mt-1">Alerte quand le stock passe en dessous</p>
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Cout par unite (GNF)</label>
        <input
          type="number"
          step="0.01"
          min="0"
          value={formData.cost_per_unit}
          onChange={(e) => handleChange('cost_per_unit', parseFloat(e.target.value) || 0)}
          className={inputClass('cost_per_unit')}
          disabled={isLoading}
        />
        {errors.cost_per_unit && <p className="text-xs text-red-600 mt-1">{errors.cost_per_unit}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Fournisseur</label>
        <input
          type="text"
          value={formData.supplier}
          onChange={(e) => handleChange('supplier', e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          placeholder="Optionnel"
          disabled={isLoading}
        />
      </div>

      <div className="flex gap-3 pt-4 border-t">
        <button
          type="button"
          onClick={onCancel}
          disabled={isLoading}
          className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={isLoading}
          className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
        >
          {isLoading && (
            <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
          )}
          {item ? 'Modifier' : 'Ajouter'}
        </button>
      </div>
    </form>
  );
}
