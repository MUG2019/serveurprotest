/**
 * Routes de gestion des modes de paiement
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer tous les modes de paiement
  router.get('/', (req, res) => {
    try {
      const includeInactive = req.query.includeInactive === 'true' || req.query.all === 'true';
      const methods = db.getAllPaymentMethods(includeInactive);
      res.json({ success: true, data: methods });
    } catch (error) {
      console.error('Erreur lors de la récupération des modes de paiement:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer un mode de paiement (admin seulement)
  router.post('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const data = {
        ...req.body,
        is_active: req.body.enabled !== undefined ? req.body.enabled : (req.body.is_active !== undefined ? req.body.is_active : 1)
      };
      delete data.enabled;

      const method = db.createPaymentMethod(data);
      res.status(201).json({ success: true, data: method });
    } catch (error) {
      console.error('Erreur lors de la création du mode de paiement:', error);

      if (error.message && error.message.includes('UNIQUE constraint failed')) {
        return res.status(400).json({ success: false, error: 'Une méthode de paiement avec ce nom existe déjà' });
      }

      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour un mode de paiement (admin seulement)
  router.patch('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const data = { ...req.body };
      if (data.enabled !== undefined) {
        data.is_active = data.enabled;
        delete data.enabled;
      }

      const method = db.updatePaymentMethod(req.params.id, data);
      res.json({ success: true, data: method });
    } catch (error) {
      console.error('Erreur lors de la mise à jour du mode de paiement:', error);

      if (error.message && error.message.includes('UNIQUE constraint failed')) {
        return res.status(400).json({ success: false, error: 'Une méthode de paiement avec ce nom existe déjà' });
      }

      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer un mode de paiement (admin seulement)
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      db.deletePaymentMethod(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur lors de la suppression du mode de paiement:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
