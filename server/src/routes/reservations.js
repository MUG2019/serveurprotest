/**
 * Routes de gestion des réservations
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer toutes les réservations à venir
  router.get('/', authenticate, (req, res) => {
    try {
      const { date, limit = 50 } = req.query;
      let reservations;
      if (date) {
        reservations = db.getReservationsByDate(parseInt(date));
      } else {
        reservations = db.getUpcomingReservations(parseInt(limit));
      }
      res.json({ success: true, data: reservations });
    } catch (error) {
      console.error('Erreur réservations:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une réservation
  router.post('/', authenticate, (req, res) => {
    try {
      const reservation = db.createReservation(req.body);
      res.status(201).json({ success: true, data: reservation });
    } catch (error) {
      console.error('Erreur création réservation:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une réservation par ID
  router.get('/:id', authenticate, (req, res) => {
    try {
      const reservation = db.getReservationById(req.params.id);
      if (!reservation) {
        return res.status(404).json({ success: false, error: 'Réservation introuvable' });
      }
      res.json({ success: true, data: reservation });
    } catch (error) {
      console.error('Erreur réservation:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour une réservation
  router.put('/:id', authenticate, (req, res) => {
    try {
      const reservation = db.updateReservation(req.params.id, req.body);
      if (!reservation) {
        return res.status(404).json({ success: false, error: 'Réservation introuvable' });
      }
      res.json({ success: true, data: reservation });
    } catch (error) {
      console.error('Erreur mise à jour réservation:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Confirmer une réservation
  router.put('/:id/confirm', authenticate, (req, res) => {
    try {
      const reservation = db.updateReservation(req.params.id, { status: 'confirmed' });
      if (!reservation) {
        return res.status(404).json({ success: false, error: 'Réservation introuvable' });
      }
      res.json({ success: true, data: reservation });
    } catch (error) {
      console.error('Erreur confirmation réservation:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Annuler une réservation
  router.put('/:id/cancel', authenticate, (req, res) => {
    try {
      const reservation = db.updateReservation(req.params.id, { status: 'cancelled' });
      if (!reservation) {
        return res.status(404).json({ success: false, error: 'Réservation introuvable' });
      }
      res.json({ success: true, data: reservation });
    } catch (error) {
      console.error('Erreur annulation réservation:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
