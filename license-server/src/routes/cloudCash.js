/**
 * Routes Cloud Cash Management
 * Gestion complète de la caisse en mode cloud
 */

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { cloudAuth, requirePermission, requireRole } = require('../middleware/cloudRoles');

// ============================================
// SOLDE DE CAISSE
// ============================================

/**
 * GET /api/cloud/cash/balance
 * Récupère le solde actuel de la caisse admin
 */
router.get('/cash/balance', cloudAuth, requirePermission('cash:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    // Calculer le solde à partir des mouvements
    const result = db.prepare(`
      SELECT
        COALESCE(SUM(CASE
          WHEN type IN ('deposit', 'opening', 'sale') THEN amount
          WHEN type IN ('withdrawal', 'expense', 'closing', 'transfer_out') THEN -amount
          ELSE 0
        END), 0) as balance
      FROM restaurant_cash_movements
      WHERE restaurant_id = ?
    `).get(restaurantId);

    res.json({
      success: true,
      data: { balance: result?.balance || 0 }
    });

  } catch (error) {
    console.error('[CloudCash] Erreur get balance:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * GET /api/cloud/cash/stock-balance
 * Récupère le solde de la caisse stock
 */
router.get('/cash/stock-balance', cloudAuth, requirePermission('cash:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    const result = db.prepare(`
      SELECT
        COALESCE(SUM(CASE
          WHEN type IN ('deposit', 'transfer_in') THEN amount
          WHEN type IN ('withdrawal', 'purchase') THEN -amount
          ELSE 0
        END), 0) as balance
      FROM restaurant_stock_cash_movements
      WHERE restaurant_id = ?
    `).get(restaurantId);

    res.json({
      success: true,
      data: { balance: result?.balance || 0 }
    });

  } catch (error) {
    console.error('[CloudCash] Erreur get stock balance:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// MOUVEMENTS DE CAISSE ADMIN
// ============================================

/**
 * GET /api/cloud/cash/movements
 * Historique des mouvements de caisse
 */
router.get('/cash/movements', cloudAuth, requirePermission('cash:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { start, end, type, limit = 100, offset = 0 } = req.query;

    let query = `
      SELECT m.*, u.name as created_by_name
      FROM restaurant_cash_movements m
      LEFT JOIN restaurant_users u ON m.created_by = u.id
      WHERE m.restaurant_id = ?
    `;
    const params = [restaurantId];

    if (start) {
      query += ` AND m.created_at >= ?`;
      params.push(parseInt(start));
    }

    if (end) {
      query += ` AND m.created_at <= ?`;
      params.push(parseInt(end));
    }

    if (type) {
      query += ` AND m.type = ?`;
      params.push(type);
    }

    query += ` ORDER BY m.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), parseInt(offset));

    const movements = db.prepare(query).all(...params);

    // Calculer les totaux pour la période
    let statsQuery = `
      SELECT
        COALESCE(SUM(CASE WHEN type IN ('deposit', 'opening', 'sale') THEN amount ELSE 0 END), 0) as total_in,
        COALESCE(SUM(CASE WHEN type IN ('withdrawal', 'expense', 'closing', 'transfer_out') THEN amount ELSE 0 END), 0) as total_out,
        COUNT(*) as total_count
      FROM restaurant_cash_movements
      WHERE restaurant_id = ?
    `;
    const statsParams = [restaurantId];

    if (start) {
      statsQuery += ` AND created_at >= ?`;
      statsParams.push(parseInt(start));
    }
    if (end) {
      statsQuery += ` AND created_at <= ?`;
      statsParams.push(parseInt(end));
    }

    const stats = db.prepare(statsQuery).get(...statsParams);

    res.json({
      success: true,
      data: movements,
      stats: {
        totalIn: stats?.total_in || 0,
        totalOut: stats?.total_out || 0,
        totalCount: stats?.total_count || 0
      },
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
    });

  } catch (error) {
    console.error('[CloudCash] Erreur get movements:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/cloud/cash/movements
 * Créer un nouveau mouvement de caisse
 */
router.post('/cash/movements', cloudAuth, requirePermission('cash:manage'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { type, amount, notes } = req.body;
    const now = Date.now();

    // Validation du type
    const validTypes = ['deposit', 'withdrawal', 'sale', 'expense', 'opening', 'closing'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        message: `Type invalide. Valeurs acceptées: ${validTypes.join(', ')}`
      });
    }

    // Validation du montant
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Montant invalide'
      });
    }

    // Calculer le solde actuel
    const currentResult = db.prepare(`
      SELECT
        COALESCE(SUM(CASE
          WHEN type IN ('deposit', 'opening', 'sale') THEN amount
          WHEN type IN ('withdrawal', 'expense', 'closing', 'transfer_out') THEN -amount
          ELSE 0
        END), 0) as balance
      FROM restaurant_cash_movements
      WHERE restaurant_id = ?
    `).get(restaurantId);

    const currentBalance = currentResult?.balance || 0;

    // Calculer le nouveau solde
    let newBalance = currentBalance;
    if (['deposit', 'opening', 'sale'].includes(type)) {
      newBalance += amountNum;
    } else if (['withdrawal', 'expense', 'closing'].includes(type)) {
      if (currentBalance < amountNum) {
        return res.status(400).json({
          success: false,
          message: `Solde insuffisant. Solde actuel: ${currentBalance.toLocaleString()} GNF`
        });
      }
      newBalance -= amountNum;
    }

    // Créer le mouvement
    const movementId = uuidv4();
    db.prepare(`
      INSERT INTO restaurant_cash_movements (id, restaurant_id, type, amount, balance, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(movementId, restaurantId, type, amountNum, newBalance, notes || null, req.user.userId, now);

    const movement = db.prepare(`
      SELECT m.*, u.name as created_by_name
      FROM restaurant_cash_movements m
      LEFT JOIN restaurant_users u ON m.created_by = u.id
      WHERE m.id = ?
    `).get(movementId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('cash_movement', movement);
    }

    res.status(201).json({
      success: true,
      data: movement
    });

  } catch (error) {
    console.error('[CloudCash] Erreur create movement:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// TRANSFERT VERS CAISSE STOCK
// ============================================

/**
 * POST /api/cloud/cash/transfer-to-stock
 * Transférer de l'argent de la caisse admin vers la caisse stock
 */
router.post('/cash/transfer-to-stock', cloudAuth, requireRole('admin'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { amount, notes } = req.body;
    const now = Date.now();

    // Validation du montant
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Montant invalide'
      });
    }

    // Vérifier le solde admin
    const currentResult = db.prepare(`
      SELECT
        COALESCE(SUM(CASE
          WHEN type IN ('deposit', 'opening', 'sale') THEN amount
          WHEN type IN ('withdrawal', 'expense', 'closing', 'transfer_out') THEN -amount
          ELSE 0
        END), 0) as balance
      FROM restaurant_cash_movements
      WHERE restaurant_id = ?
    `).get(restaurantId);

    const currentBalance = currentResult?.balance || 0;

    if (currentBalance < amountNum) {
      return res.status(400).json({
        success: false,
        message: `Solde insuffisant. Solde actuel: ${currentBalance.toLocaleString()} GNF`
      });
    }

    // 1. Créer le mouvement de retrait dans caisse admin
    const adminMovementId = uuidv4();
    const newAdminBalance = currentBalance - amountNum;

    db.prepare(`
      INSERT INTO restaurant_cash_movements (id, restaurant_id, type, amount, balance, notes, created_by, created_at)
      VALUES (?, ?, 'transfer_out', ?, ?, ?, ?, ?)
    `).run(adminMovementId, restaurantId, amountNum, newAdminBalance, `Transfert vers caisse stock${notes ? ` - ${notes}` : ''}`, req.user.userId, now);

    // 2. Calculer le solde stock actuel
    const stockResult = db.prepare(`
      SELECT
        COALESCE(SUM(CASE
          WHEN type IN ('deposit', 'transfer_in') THEN amount
          WHEN type IN ('withdrawal', 'purchase') THEN -amount
          ELSE 0
        END), 0) as balance
      FROM restaurant_stock_cash_movements
      WHERE restaurant_id = ?
    `).get(restaurantId);

    const stockBalance = stockResult?.balance || 0;
    const newStockBalance = stockBalance + amountNum;

    // 3. Créer le mouvement de dépôt dans caisse stock
    const stockMovementId = uuidv4();
    db.prepare(`
      INSERT INTO restaurant_stock_cash_movements (id, restaurant_id, type, amount, balance, notes, reference_id, created_by, created_at)
      VALUES (?, ?, 'transfer_in', ?, ?, ?, ?, ?, ?)
    `).run(stockMovementId, restaurantId, amountNum, newStockBalance, `Transfert depuis caisse admin${notes ? ` - ${notes}` : ''}`, adminMovementId, req.user.userId, now);

    const adminMovement = db.prepare(`SELECT * FROM restaurant_cash_movements WHERE id = ?`).get(adminMovementId);
    const stockMovement = db.prepare(`SELECT * FROM restaurant_stock_cash_movements WHERE id = ?`).get(stockMovementId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('cash_transfer', {
        adminMovement,
        stockMovement,
        amount: amountNum,
        newAdminBalance,
        newStockBalance
      });
    }

    res.status(201).json({
      success: true,
      data: {
        adminMovement,
        stockMovement,
        amount: amountNum,
        newAdminBalance,
        newStockBalance
      }
    });

  } catch (error) {
    console.error('[CloudCash] Erreur transfer to stock:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// MOUVEMENTS CAISSE STOCK
// ============================================

/**
 * GET /api/cloud/cash/stock-movements
 * Historique des mouvements de caisse stock
 */
router.get('/cash/stock-movements', cloudAuth, requirePermission('cash:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { start, end, type, limit = 100, offset = 0 } = req.query;

    let query = `
      SELECT m.*, u.name as created_by_name
      FROM restaurant_stock_cash_movements m
      LEFT JOIN restaurant_users u ON m.created_by = u.id
      WHERE m.restaurant_id = ?
    `;
    const params = [restaurantId];

    if (start) {
      query += ` AND m.created_at >= ?`;
      params.push(parseInt(start));
    }

    if (end) {
      query += ` AND m.created_at <= ?`;
      params.push(parseInt(end));
    }

    if (type) {
      query += ` AND m.type = ?`;
      params.push(type);
    }

    query += ` ORDER BY m.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), parseInt(offset));

    const movements = db.prepare(query).all(...params);

    // Stats
    let statsQuery = `
      SELECT
        COALESCE(SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE 0 END), 0) as total_in,
        COALESCE(SUM(CASE WHEN type IN ('withdrawal', 'purchase') THEN amount ELSE 0 END), 0) as total_out,
        COUNT(*) as total_count
      FROM restaurant_stock_cash_movements
      WHERE restaurant_id = ?
    `;
    const statsParams = [restaurantId];

    if (start) {
      statsQuery += ` AND created_at >= ?`;
      statsParams.push(parseInt(start));
    }
    if (end) {
      statsQuery += ` AND created_at <= ?`;
      statsParams.push(parseInt(end));
    }

    const stats = db.prepare(statsQuery).get(...statsParams);

    res.json({
      success: true,
      data: movements,
      stats: {
        totalIn: stats?.total_in || 0,
        totalOut: stats?.total_out || 0,
        totalCount: stats?.total_count || 0
      }
    });

  } catch (error) {
    console.error('[CloudCash] Erreur get stock movements:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/cloud/cash/stock-movements
 * Créer un mouvement de caisse stock (ex: paiement fournisseur)
 */
router.post('/cash/stock-movements', cloudAuth, requirePermission('stock:purchase'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { type, amount, notes, reference_id } = req.body;
    const now = Date.now();

    // Validation du type
    const validTypes = ['deposit', 'withdrawal', 'purchase'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        message: `Type invalide. Valeurs acceptées: ${validTypes.join(', ')}`
      });
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Montant invalide'
      });
    }

    // Calculer le solde actuel
    const currentResult = db.prepare(`
      SELECT
        COALESCE(SUM(CASE
          WHEN type IN ('deposit', 'transfer_in') THEN amount
          WHEN type IN ('withdrawal', 'purchase') THEN -amount
          ELSE 0
        END), 0) as balance
      FROM restaurant_stock_cash_movements
      WHERE restaurant_id = ?
    `).get(restaurantId);

    const currentBalance = currentResult?.balance || 0;

    // Calculer le nouveau solde
    let newBalance = currentBalance;
    if (type === 'deposit') {
      newBalance += amountNum;
    } else {
      if (currentBalance < amountNum) {
        return res.status(400).json({
          success: false,
          message: `Solde insuffisant. Solde actuel: ${currentBalance.toLocaleString()} GNF`
        });
      }
      newBalance -= amountNum;
    }

    const movementId = uuidv4();
    db.prepare(`
      INSERT INTO restaurant_stock_cash_movements (id, restaurant_id, type, amount, balance, notes, reference_id, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(movementId, restaurantId, type, amountNum, newBalance, notes || null, reference_id || null, req.user.userId, now);

    const movement = db.prepare(`SELECT * FROM restaurant_stock_cash_movements WHERE id = ?`).get(movementId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_cash_movement', movement);
    }

    res.status(201).json({
      success: true,
      data: movement
    });

  } catch (error) {
    console.error('[CloudCash] Erreur create stock movement:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

module.exports = router;
