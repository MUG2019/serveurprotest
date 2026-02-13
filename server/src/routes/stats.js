/**
 * Routes des statistiques et rapports
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer les statistiques du jour
  router.get('/daily', (req, res) => {
    try {
      const stats = db.getDailyStats();
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur lors de la récupération des statistiques:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les statistiques du dashboard
  router.get('/dashboard', authenticate, authorize('admin'), (req, res) => {
    try {
      // Vérifier les commandes en retard et créer des alertes si nécessaire
      try {
        db.checkDelayedOrders();
      } catch (e) { /* ignore */ }

      const stats = db.getDashboardStats();
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur lors de la récupération des stats dashboard:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer le rapport financier
  router.get('/finance/report', authenticate, authorize('admin'), (req, res) => {
    try {
      const { start, end } = req.query;
      const report = db.getFinanceReport(parseInt(start), parseInt(end));
      res.json({ success: true, data: report });
    } catch (error) {
      console.error('Erreur lors de la génération du rapport:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Exporter le rapport en Excel
  router.get('/finance/export-excel', authenticate, authorize('admin'), (req, res) => {
    try {
      const { start, end } = req.query;
      const xlsx = require('xlsx');

      const report = db.getFinanceReport(parseInt(start), parseInt(end));

      // Créer le workbook
      const wb = xlsx.utils.book_new();

      // Feuille résumé
      const summaryData = [
        ['Rapport Financier'],
        ['Période', new Date(parseInt(start)).toLocaleDateString(), 'au', new Date(parseInt(end)).toLocaleDateString()],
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

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=rapport_${start}_${end}.xlsx`);
      res.send(buffer);
    } catch (error) {
      console.error('Erreur lors de l\'export Excel:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Performance du personnel
  router.get('/staff-performance', authenticate, authorize('admin'), (req, res) => {
    try {
      const { start, end } = req.query;
      const performance = db.getStaffPerformance(parseInt(start), parseInt(end));
      res.json({ success: true, data: performance });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Articles les plus vendus
  router.get('/top-items', authenticate, authorize('admin'), (req, res) => {
    try {
      const { limit = 10, start, end } = req.query;
      const topItems = db.getTopSellingItems(parseInt(limit), parseInt(start), parseInt(end));
      res.json({ success: true, data: topItems });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Statistiques filtrées par période
  router.get('/filtered', authenticate, authorize('admin'), (req, res) => {
    try {
      const { start, end } = req.query;
      const stats = db.getStatsByPeriod(parseInt(start), parseInt(end));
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
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Statistiques par mode de paiement
  router.get('/payment-stats', authenticate, authorize('admin'), (req, res) => {
    try {
      const { start, end } = req.query;
      const stats = db.getPaymentStats(parseInt(start), parseInt(end));
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur payment stats:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Statistiques par type de commande
  router.get('/order-type-stats', authenticate, authorize('admin'), (req, res) => {
    try {
      const { start, end } = req.query;
      const stats = db.getOrderTypeStats(parseInt(start), parseInt(end));
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur order type stats:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Performance d'un utilisateur spécifique
  router.get('/staff/:userId', authenticate, authorize('admin'), (req, res) => {
    try {
      const { start, end } = req.query;
      const serverName = decodeURIComponent(req.params.userId);
      const details = db.getStaffDetail(serverName, parseInt(start), parseInt(end));
      res.json({ success: true, data: details });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
