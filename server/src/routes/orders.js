/**
 * Routes de gestion des commandes
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, io, { authenticate }) {

  // Récupérer toutes les commandes avec filtres optionnels
  router.get('/', authenticate, (req, res) => {
    try {
      const { status, start, end, limit = 500 } = req.query;
      let orders;

      if (status) {
        orders = db.getOrdersByStatus(status);
      } else if (start && end) {
        orders = db.getOrdersByPeriod(parseInt(start), parseInt(end));
      } else {
        orders = db.getAllOrders(parseInt(limit));
      }

      res.json({ success: true, data: orders });
    } catch (error) {
      console.error('Erreur lors de la récupération des commandes:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer toutes les commandes actives
  router.get('/active', authenticate, (req, res) => {
    try {
      const orders = db.getActiveOrders();
      res.json({ success: true, data: orders });
    } catch (error) {
      console.error('Erreur lors de la récupération des commandes:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une commande par ID
  router.get('/:id', (req, res) => {
    try {
      const order = db.getOrderById(req.params.id);
      if (!order) {
        return res.status(404).json({ success: false, error: 'Commande introuvable' });
      }
      res.json({ success: true, data: order });
    } catch (error) {
      console.error('Erreur lors de la récupération de la commande:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une commande
  router.post('/', (req, res) => {
    try {
      // Vérifier le stock pour chaque article
      const outOfStock = [];
      for (const item of req.body.items) {
        const stockCheck = db.checkStock(item.menu_item_id, item.quantity);
        if (!stockCheck.available) {
          outOfStock.push({
            name: item.name,
            reason: stockCheck.reason,
            available_stock: stockCheck.stock
          });
        }
      }

      // Si des articles ne sont pas disponibles, retourner une erreur
      if (outOfStock.length > 0) {
        return res.status(400).json({
          success: false,
          error: 'Articles non disponibles',
          out_of_stock: outOfStock
        });
      }

      // Créer la commande (le stock est décrementé dans la transaction)
      const order = db.createOrder(req.body);

      // Audit log
      try {
        db.createAuditLog({
          action: 'order_created',
          entity_type: 'order',
          entity_id: order.id,
          new_value: { table_name: order.table_name, total_amount: order.total_amount, items_count: req.body.items.length },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      // Broadcast via WebSocket
      io.emit('order_created', order);

      // Émettre également la mise à jour de la session pour actualiser le total
      if (order.bill_session_id) {
        const updatedSession = db.getBillSessionById(order.bill_session_id);
        if (updatedSession) {
          io.emit('bill_session_updated', updatedSession);
        }
      }

      // Émettre la mise à jour du statut de la table (occupée)
      if (order.table_name) {
        const table = db.getTableByNumber(order.table_name);
        if (table) {
          io.emit('table_updated', table);
        }
      }

      res.status(201).json({ success: true, data: order });
    } catch (error) {
      console.error('Erreur lors de la création de la commande:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour le statut d'une commande
  router.patch('/:id/status', (req, res) => {
    try {
      const { status } = req.body;
      const oldOrder = db.getOrderById(req.params.id);
      const order = db.updateOrderStatus(req.params.id, status);

      if (!order) {
        return res.status(404).json({ success: false, error: 'Commande introuvable' });
      }

      // Audit log
      try {
        db.createAuditLog({
          action: 'order_status_changed',
          entity_type: 'order',
          entity_id: order.id,
          old_value: { status: oldOrder?.status },
          new_value: { status: order.status, table_name: order.table_name },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      // Broadcast via WebSocket
      io.emit('order_updated', order);

      // Si la commande a une session, émettre la mise à jour de la session
      if (order.bill_session_id) {
        const session = db.getBillSessionById(order.bill_session_id);
        if (session) {
          io.emit('bill_session_updated', session);
        }
      }

      res.json({ success: true, data: order });
    } catch (error) {
      console.error('Erreur lors de la mise à jour de la commande:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Annuler une commande
  router.patch('/:id/cancel', (req, res) => {
    try {
      const order = db.getOrderById(req.params.id);

      if (!order) {
        return res.status(404).json({ success: false, error: 'Commande introuvable' });
      }

      if (order.status !== 'new') {
        return res.status(400).json({
          success: false,
          error: 'Impossible d\'annuler - la commande est déjà en cours de préparation'
        });
      }

      const cancelledOrder = db.updateOrderStatus(req.params.id, 'cancelled');

      // Restaurer le stock pour chaque article de la commande
      if (order.items && order.items.length > 0) {
        for (const item of order.items) {
          db.incrementStock(item.menu_item_id, item.quantity);
        }
      }

      // Mettre à jour le total de la session (exclut maintenant les annulées)
      if (order.bill_session_id) {
        db.updateBillSessionTotal(order.bill_session_id);

        // Si plus aucune commande active sur la table, libérer la table
        const session = db.getBillSessionById(order.bill_session_id);
        if (session && session.total_amount === 0) {
          db.updateTableStatus(order.table_name, 'free');
          io.emit('table_updated', db.getTableByNumber(order.table_name));
        }
      }

      // Audit log
      try {
        db.createAuditLog({
          action: 'order_cancelled',
          entity_type: 'order',
          entity_id: cancelledOrder.id,
          old_value: { status: 'new' },
          new_value: { status: 'cancelled', table_name: cancelledOrder.table_name, total_amount: cancelledOrder.total_amount },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      io.emit('order_cancelled', cancelledOrder);
      io.emit('order_updated', cancelledOrder);

      if (cancelledOrder.bill_session_id) {
        const session = db.getBillSessionById(cancelledOrder.bill_session_id);
        if (session) {
          io.emit('bill_session_updated', session);
        }
      }

      res.json({ success: true, data: cancelledOrder });
    } catch (error) {
      console.error('Erreur lors de l\'annulation de la commande:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Ajouter des articles à une commande existante
  router.post('/:id/add-items', (req, res) => {
    try {
      const order = db.getOrderById(req.params.id);

      if (!order) {
        return res.status(404).json({ success: false, error: 'Commande introuvable' });
      }

      if (order.status !== 'new') {
        return res.status(400).json({
          success: false,
          error: 'Impossible d\'ajouter - commande déjà en préparation'
        });
      }

      // Vérifier le stock
      const outOfStock = [];
      for (const item of req.body.items) {
        const stockCheck = db.checkStock(item.menu_item_id, item.quantity);
        if (!stockCheck.available) {
          outOfStock.push({
            name: item.name,
            reason: stockCheck.reason,
            available_stock: stockCheck.stock
          });
        }
      }

      if (outOfStock.length > 0) {
        return res.status(400).json({
          success: false,
          error: 'Articles non disponibles',
          out_of_stock: outOfStock
        });
      }

      const updatedOrder = db.addItemsToOrder(req.params.id, req.body.items);

      for (const item of req.body.items) {
        db.decrementStock(item.menu_item_id, item.quantity);
      }

      io.emit('order_updated', updatedOrder);

      if (updatedOrder.bill_session_id) {
        const session = db.getBillSessionById(updatedOrder.bill_session_id);
        if (session) {
          io.emit('bill_session_updated', session);
        }
      }

      res.json({ success: true, data: updatedOrder });
    } catch (error) {
      console.error('Erreur lors de l\'ajout d\'articles:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les paiements d'une commande
  router.get('/:id/payments', (req, res) => {
    try {
      const payments = db.getOrderPayments(req.params.id);
      res.json({ success: true, data: payments });
    } catch (error) {
      console.error('Erreur récupération paiements commande:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Modifier une commande
  router.put('/:id', (req, res) => {
    try {
      const order = db.getOrderById(req.params.id);

      if (!order) {
        return res.status(404).json({ success: false, error: 'Commande introuvable' });
      }

      if (order.status !== 'new') {
        return res.status(400).json({
          success: false,
          error: 'Impossible de modifier - commande déjà en préparation'
        });
      }

      const updatedOrder = db.updateOrder(req.params.id, req.body);
      io.emit('order_updated', updatedOrder);

      // Émettre la mise à jour de la session pour actualiser le total
      if (updatedOrder.bill_session_id) {
        const session = db.getBillSessionById(updatedOrder.bill_session_id);
        if (session) {
          io.emit('bill_session_updated', session);
        }
      }

      res.json({ success: true, data: updatedOrder });
    } catch (error) {
      console.error('Erreur lors de la modification de la commande:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
