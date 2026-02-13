/**
 * Routes de gestion des utilisateurs
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');

module.exports = function(db, { authenticate, authorize, sensitiveLimiter }) {

  // Récupérer tous les utilisateurs (admin seulement)
  router.get('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const users = db.getAllUsers();
      res.json({ success: true, data: users });
    } catch (error) {
      console.error('Erreur lors de la récupération des utilisateurs:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les utilisateurs par rôle (admin seulement)
  router.get('/role/:role', authenticate, authorize('admin'), (req, res) => {
    try {
      const users = db.getUsersByRole(req.params.role);
      res.json({ success: true, data: users });
    } catch (error) {
      console.error('Erreur lors de la récupération des utilisateurs:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer un utilisateur (admin seulement, rate limité)
  router.post('/', sensitiveLimiter, authenticate, authorize('admin'), async (req, res) => {
    try {
      const { username, password, full_name, role, email, phone } = req.body;

      // Hash du mot de passe
      const password_hash = await bcrypt.hash(password, 10);

      const user = db.createUser({
        username,
        password_hash,
        full_name,
        role,
        email,
        phone
      });

      // Audit log
      try {
        db.createAuditLog({
          user_id: req.user.id,
          action: 'user_created',
          entity_type: 'user',
          entity_id: user.id,
          new_value: { username: user.username, full_name: user.full_name, role: user.role },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      // Ne pas retourner le hash
      const { password_hash: _, ...userData } = user;
      res.status(201).json({ success: true, data: userData });
    } catch (error) {
      console.error('Erreur lors de la création de l\'utilisateur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour un utilisateur (admin seulement)
  router.patch('/:id', authenticate, authorize('admin'), async (req, res) => {
    try {
      const oldUser = db.getUserById(req.params.id);
      const updates = { ...req.body };

      // Si le mot de passe est fourni, le hasher
      if (updates.password) {
        updates.password_hash = await bcrypt.hash(updates.password, 10);
        delete updates.password;
      }

      const user = db.updateUser(req.params.id, updates);

      // Audit log
      try {
        const changedFields = Object.keys(req.body).filter(k => k !== 'password');
        db.createAuditLog({
          user_id: req.user.id,
          action: 'user_updated',
          entity_type: 'user',
          entity_id: user.id,
          old_value: { username: oldUser?.username, role: oldUser?.role },
          new_value: { username: user.username, role: user.role, changed_fields: changedFields },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      const { password_hash, ...userData } = user;

      res.json({ success: true, data: userData });
    } catch (error) {
      console.error('Erreur lors de la mise à jour de l\'utilisateur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer un utilisateur (admin seulement)
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const userToDelete = db.getUserById(req.params.id);
      db.deleteUser(req.params.id);

      // Audit log
      try {
        db.createAuditLog({
          user_id: req.user.id,
          action: 'user_deleted',
          entity_type: 'user',
          entity_id: req.params.id,
          old_value: { username: userToDelete?.username, full_name: userToDelete?.full_name, role: userToDelete?.role },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      res.json({ success: true });
    } catch (error) {
      console.error('Erreur lors de la suppression de l\'utilisateur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
