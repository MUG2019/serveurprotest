/**
 * Routes des statistiques et rapports - SECURISEES
 * Toutes les routes nécessitent une authentification
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Middleware de validation des dates
  const validateDateRange = (req, res, next) => {
    const { start, end } = req.query;

    if (start !== undefined) {
      const startNum = parseInt(start);
      if (isNaN(startNum) || startNum < 0) {
        return res.status(400).json({ success: false, error: 'Date de début invalide' });
      }
      req.validatedStart = startNum;
    }

    if (end !== undefined) {
      const endNum = parseInt(end);
      if (isNaN(endNum) || endNum < 0) {
        return res.status(400).json({ success: false, error: 'Date de fin invalide' });
      }
      req.validatedEnd = endNum;
    }

    if (req.validatedStart && req.validatedEnd && req.validatedStart > req.validatedEnd) {
      return res.status(400).json({ success: false, error: 'La date de début doit être avant la date de fin' });
    }

    next();
  };

  // Récupérer les statistiques du jour - AUTHENTIFIE
  router.get('/daily', authenticate, authorize('admin', 'manager'), (req, res) => {
    try {
      const stats = db.getDailyStats();
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur lors de la récupération des statistiques:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Récupérer les statistiques du dashboard - ADMIN UNIQUEMENT
  router.get('/dashboard', authenticate, authorize('admin', 'manager'), (req, res) => {
    try {
      // Vérifier les commandes en retard et créer des alertes si nécessaire
      try {
        db.checkDelayedOrders();
      } catch (e) { /* ignore */ }

      const stats = db.getDashboardStats();
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur lors de la récupération des stats dashboard:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Récupérer le rapport financier - ADMIN UNIQUEMENT
  router.get('/finance/report', authenticate, authorize('admin'), validateDateRange, (req, res) => {
    try {
      const start = req.validatedStart || (Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 jours par défaut
      const end = req.validatedEnd || Date.now();

      const report = db.getFinanceReport(start, end);
      res.json({ success: true, data: report });
    } catch (error) {
      console.error('Erreur lors de la génération du rapport:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Exporter le rapport en Excel - ADMIN UNIQUEMENT
  router.get('/finance/export-excel', authenticate, authorize('admin'), validateDateRange, (req, res) => {
    try {
      const start = req.validatedStart || (Date.now() - 30 * 24 * 60 * 60 * 1000);
      const end = req.validatedEnd || Date.now();

      const xlsx = require('xlsx');
      const report = db.getFinanceReport(start, end);

      // Créer le workbook
      const wb = xlsx.utils.book_new();

      // Feuille résumé
      const summaryData = [
        ['Rapport Financier'],
        ['Période', new Date(start).toLocaleDateString(), 'au', new Date(end).toLocaleDateString()],
        [],
        ['Chiffre d\'affaires', report.totalRevenue],
        ['Nombre de commandes', report.totalOrders],
        ['Ticket moyen', report.averageTicket],
      ];
      const summarySheet = xlsx.utils.aoa_to_sheet(summaryData);
      xlsx.utils.book_append_sheet(wb, summarySheet, 'Résumé');

      // Feuille détails par jour
      if (report.dailyBreakdown) {
        const dailySheet = xlsx.utils.json_to_sheet(report.dailyBreakdown);
        xlsx.utils.book_append_sheet(wb, dailySheet, 'Par jour');
      }

      // Générer le buffer
      const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

      // Log d'audit pour l'export
      try {
        db.createAuditLog({
          user_id: req.user.id,
          action: 'export_finance_report',
          entity_type: 'report',
          new_value: { start, end },
          ip_address: req.ip
        });
      } catch (e) { /* ignore */ }

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=rapport_${start}_${end}.xlsx`);
      res.send(buffer);
    } catch (error) {
      console.error('Erreur lors de l\'export Excel:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Performance du personnel - ADMIN UNIQUEMENT
  router.get('/staff-performance', authenticate, authorize('admin'), validateDateRange, (req, res) => {
    try {
      const start = req.validatedStart;
      const end = req.validatedEnd;
      const performance = db.getStaffPerformance(start, end);
      res.json({ success: true, data: performance });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Articles les plus vendus - ADMIN UNIQUEMENT
  router.get('/top-items', authenticate, authorize('admin', 'manager'), validateDateRange, (req, res) => {
    try {
      const limitParam = parseInt(req.query.limit) || 10;
      const limit = Math.min(Math.max(limitParam, 1), 100); // Entre 1 et 100

      const topItems = db.getTopSellingItems(limit, req.validatedStart, req.validatedEnd);
      res.json({ success: true, data: topItems });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Statistiques filtrées par période - ADMIN UNIQUEMENT
  router.get('/filtered', authenticate, authorize('admin', 'manager'), validateDateRange, (req, res) => {
    try {
      const stats = db.getStatsByPeriod(req.validatedStart, req.validatedEnd);
      res.json({
        success: true,
        data: {
          sales: {
            total_sales: stats.revenue,
            total_orders: stats.orders,
            average_order: stats.average_order,
            served_orders: stats.served_orders,
            served_revenue: stats.served_revenue,
            active_orders: stats.active_orders,
            cancelled_orders: stats.cancelled_orders,
          },
          daily: [],
          expenses: { items: [], total: 0 },
          profit: stats.served_revenue,
        }
      });
    } catch (error) {
      console.error('Erreur stats filtrées:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Statistiques par mode de paiement - ADMIN UNIQUEMENT
  router.get('/payment-stats', authenticate, authorize('admin'), validateDateRange, (req, res) => {
    try {
      const stats = db.getPaymentStats(req.validatedStart, req.validatedEnd);
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur payment stats:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Statistiques par type de commande - ADMIN UNIQUEMENT
  router.get('/order-type-stats', authenticate, authorize('admin', 'manager'), validateDateRange, (req, res) => {
    try {
      const stats = db.getOrderTypeStats(req.validatedStart, req.validatedEnd);
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur order type stats:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Performance d'un utilisateur spécifique - ADMIN UNIQUEMENT
  router.get('/staff/:userId', authenticate, authorize('admin'), validateDateRange, (req, res) => {
    try {
      // Validation et sanitization du paramètre
      const serverName = decodeURIComponent(req.params.userId);

      // Vérifier que le nom ne contient pas de caractères dangereux
      if (!/^[a-zA-ZÀ-ÿ0-9\s\-_]+$/.test(serverName)) {
        return res.status(400).json({ success: false, error: 'Nom de serveur invalide' });
      }

      const details = db.getStaffDetail(serverName, req.validatedStart, req.validatedEnd);
      res.json({ success: true, data: details });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  return router;
};
