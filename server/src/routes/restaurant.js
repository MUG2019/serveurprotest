/**
 * Routes des informations du restaurant
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Types d'établissements disponibles
  const ESTABLISHMENT_TYPES = {
    restaurant: { label: 'Restaurant', icon: '🍽️' },
    bar: { label: 'Bar', icon: '🍺' },
    nightclub: { label: 'Boîte de nuit', icon: '🎉' },
    shisha_lounge: { label: 'Shisha Lounge', icon: '💨' },
    cafe: { label: 'Café', icon: '☕' },
    fast_food: { label: 'Fast Food', icon: '🍔' },
    hotel_restaurant: { label: 'Restaurant d\'hôtel', icon: '🏨' },
    other: { label: 'Autre', icon: '🏪' }
  };

  // Récupérer les informations du restaurant
  router.get('/', (req, res) => {
    try {
      const info = db.getRestaurantInfo();

      // Ajouter le type d'établissement depuis la config
      const establishmentType = db.getConfig('establishment_type') || 'restaurant';
      const typeInfo = ESTABLISHMENT_TYPES[establishmentType] || ESTABLISHMENT_TYPES.restaurant;

      res.json({
        success: true,
        data: {
          ...info,
          establishmentType,
          establishmentTypeLabel: typeInfo.label,
          establishmentTypeIcon: typeInfo.icon
        }
      });
    } catch (error) {
      console.error('Erreur lors de la récupération des informations:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour les informations du restaurant (admin seulement)
  router.put('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const info = db.updateRestaurantInfo(req.body);
      res.json({ success: true, data: info });
    } catch (error) {
      console.error('Erreur lors de la mise à jour des informations:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
