/**
 * Report Export Utility - Génération PDF et Excel pour les rapports
 * Design moderne et professionnel - Version complète avec toutes les données
 */
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import XLSX from 'xlsx';

// Couleurs du thème
const COLORS = {
  primary: '#1E3A5F',      // Bleu foncé pour les en-têtes
  secondary: '#2E5077',    // Bleu secondaire
  accent: '#10B981',       // Vert accent
  text: '#1F2937',         // Texte principal
  textLight: '#6B7280',    // Texte secondaire
  border: '#E5E7EB',       // Bordures
  background: '#F9FAFB',   // Fond alterné
  white: '#FFFFFF',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
};

// Limite de lignes pour PDF (pour éviter fichiers trop volumineux)
// Les fichiers Excel contiennent toutes les données
const PDF_MAX_ROWS = 50;

// Formater les nombres en monnaie (devise dynamique)
const formatCurrency = (amount, currency = 'GNF') => {
  return new Intl.NumberFormat('fr-FR', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0) + ' ' + currency;
};

// Formater les dates
const formatDate = (timestamp) => {
  if (!timestamp) return '-';
  const date = new Date(timestamp);
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const formatDateTime = (timestamp) => {
  if (!timestamp) return '-';
  const date = new Date(timestamp);
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

// ============================================
// GÉNÉRATION HTML POUR PDF
// ============================================

const generatePDFStyles = () => `
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: 'Helvetica Neue', Arial, sans-serif;
      font-size: 9px;
      color: ${COLORS.text};
      background: white;
      padding: 15px;
    }
    .header {
      background: linear-gradient(135deg, ${COLORS.primary} 0%, ${COLORS.secondary} 100%);
      color: white;
      padding: 15px;
      margin: -15px -15px 15px -15px;
    }
    .header h1 {
      font-size: 18px;
      font-weight: 600;
      margin-bottom: 3px;
    }
    .header .subtitle {
      font-size: 10px;
      opacity: 0.9;
    }
    .header .period {
      font-size: 9px;
      margin-top: 8px;
      opacity: 0.8;
    }
    .section {
      margin-bottom: 15px;
    }
    .section-title {
      background: ${COLORS.primary};
      color: white;
      padding: 8px 12px;
      font-size: 10px;
      font-weight: 600;
      margin-bottom: 0;
    }
    .kpi-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 15px;
    }
    .kpi-card {
      flex: 1;
      min-width: 100px;
      background: ${COLORS.background};
      border: 1px solid ${COLORS.border};
      border-radius: 6px;
      padding: 10px;
      text-align: center;
    }
    .kpi-value {
      font-size: 14px;
      font-weight: 700;
      color: ${COLORS.primary};
      margin-bottom: 3px;
    }
    .kpi-label {
      font-size: 8px;
      color: ${COLORS.textLight};
      text-transform: uppercase;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8px;
      margin-bottom: 10px;
    }
    th {
      background: ${COLORS.primary};
      color: white;
      padding: 6px 5px;
      text-align: left;
      font-weight: 600;
      font-size: 8px;
      text-transform: uppercase;
    }
    th:last-child, td:last-child {
      text-align: right;
    }
    td {
      padding: 5px;
      border-bottom: 1px solid ${COLORS.border};
    }
    tr:nth-child(even) {
      background: ${COLORS.background};
    }
    .total-row {
      background: ${COLORS.primary} !important;
      color: white;
      font-weight: 700;
    }
    .total-row td {
      border-bottom: none;
    }
    .amount {
      font-weight: 600;
      font-family: 'Courier New', monospace;
    }
    .amount-positive {
      color: ${COLORS.success};
    }
    .amount-negative {
      color: ${COLORS.danger};
    }
    .footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 2px solid ${COLORS.border};
      text-align: center;
      font-size: 8px;
      color: ${COLORS.textLight};
    }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 8px;
      font-size: 7px;
      font-weight: 600;
    }
    .badge-success { background: #D1FAE5; color: #065F46; }
    .badge-warning { background: #FEF3C7; color: #92400E; }
    .badge-danger { background: #FEE2E2; color: #991B1B; }
    .page-break { page-break-before: always; }
    .cancelled-alert {
      background: #FEE2E2;
      border: 1px solid #FECACA;
      padding: 8px;
      border-radius: 6px;
      margin-bottom: 15px;
      color: #991B1B;
      font-weight: 500;
    }
  </style>
`;

// ============================================
// EXPORT VENTES - VERSION COMPLÈTE
// ============================================

export const exportSalesReport = async (data, period, format = 'pdf', currency = 'GNF') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Ventes_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    const html = generateSalesPDFHtml(data, periodLabel, currency);
    return await generatePDF(html, fileName);
  } else {
    return await generateSalesExcel(data, periodLabel, fileName, currency);
  }
};

const generateSalesPDFHtml = (data, periodLabel, currency = 'GNF') => {
  // Formatter local avec la devise
  const fmt = (amount) => formatCurrency(amount, currency);

  const summary = data?.summary || {};
  const salesByType = data?.salesByType || [];
  const salesByCategory = data?.salesByCategory || [];
  const topProducts = data?.topProducts || [];
  const allProductsSold = data?.allProductsSold || [];
  const ordersList = data?.ordersList || [];
  const salesByHour = data?.salesByHour || [];
  const salesByDay = data?.salesByDay || [];
  const peakHour = data?.peakHour;
  const bestDay = data?.bestDay;

  // Séparer commandes servies et annulées
  const servedOrders = ordersList.filter(o => o.status === 'served');
  const cancelledOrders = ordersList.filter(o => o.status === 'cancelled');
  const totalCancelled = cancelledOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);

  const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      ${generatePDFStyles()}
    </head>
    <body>
      <div class="header">
        <h1>RAPPORT COMPLET DES VENTES</h1>
        <div class="subtitle">Analyse détaillée des performances commerciales</div>
        <div class="period">Période: ${periodLabel} | Généré le ${formatDateTime(Date.now())}</div>
      </div>

      <!-- KPIs -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-value">${formatCurrency(summary.totalRevenue)}</div>
          <div class="kpi-label">Chiffre d'Affaires</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${summary.totalOrders || 0}</div>
          <div class="kpi-label">Commandes</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${formatCurrency(summary.averageOrder)}</div>
          <div class="kpi-label">Panier Moyen</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${summary.tablesServed || 0}</div>
          <div class="kpi-label">Tables Servies</div>
        </div>
      </div>

      <!-- Alerte Commandes Annulées -->
      ${cancelledOrders.length > 0 ? `
      <div class="cancelled-alert">
        ⚠️ ${cancelledOrders.length} commande(s) annulée(s) - Non comptabilisé: ${formatCurrency(totalCancelled)}
      </div>
      ` : ''}

      <!-- Insights -->
      ${(peakHour || bestDay) ? `
      <div style="display: flex; gap: 10px; margin-bottom: 15px;">
        ${peakHour ? `<div class="kpi-card" style="flex: 1;"><strong>Heure de pointe:</strong> ${peakHour.hour}h</div>` : ''}
        ${bestDay ? `<div class="kpi-card" style="flex: 1;"><strong>Meilleur jour:</strong> ${bestDay.name}</div>` : ''}
      </div>
      ` : ''}

      <!-- Ventes par Type -->
      ${salesByType.length > 0 ? `
      <div class="section">
        <div class="section-title">VENTES PAR TYPE DE COMMANDE</div>
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Commandes</th>
              <th>Montant</th>
            </tr>
          </thead>
          <tbody>
            ${salesByType.map(item => `
              <tr>
                <td>${item.type === 'dine_in' ? 'Sur place' : item.type === 'takeaway' ? 'À emporter' : item.type === 'delivery' ? 'Livraison' : item.type || 'Sur place'}</td>
                <td>${item.count || 0}</td>
                <td class="amount">${formatCurrency(item.amount || item.total)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td>TOTAL</td>
              <td>${salesByType.reduce((sum, i) => sum + (i.count || 0), 0)}</td>
              <td class="amount">${formatCurrency(salesByType.reduce((sum, i) => sum + (i.amount || i.total || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Ventes par Catégorie -->
      ${salesByCategory.length > 0 ? `
      <div class="section">
        <div class="section-title">VENTES PAR CATÉGORIE</div>
        <table>
          <thead>
            <tr>
              <th>Catégorie</th>
              <th>Articles</th>
              <th>Montant</th>
            </tr>
          </thead>
          <tbody>
            ${salesByCategory.map(item => `
              <tr>
                <td>${item.category || 'Sans catégorie'}</td>
                <td>${item.count || 0}</td>
                <td class="amount">${formatCurrency(item.amount || item.total)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td>TOTAL</td>
              <td>${salesByCategory.reduce((sum, i) => sum + (i.count || 0), 0)}</td>
              <td class="amount">${formatCurrency(salesByCategory.reduce((sum, i) => sum + (i.amount || i.total || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Top Produits -->
      ${topProducts.length > 0 ? `
      <div class="section">
        <div class="section-title">TOP PRODUITS</div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Produit</th>
              <th>Qté</th>
              <th>Revenus</th>
            </tr>
          </thead>
          <tbody>
            ${topProducts.map((item, index) => `
              <tr>
                <td>${index < 3 ? ['🥇', '🥈', '🥉'][index] : index + 1}</td>
                <td>${item.name || 'Produit'}</td>
                <td>${item.quantity || item.quantity_sold || 0}</td>
                <td class="amount">${formatCurrency(item.revenue || item.total_revenue)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Tous les Produits Vendus (limité pour PDF) -->
      ${allProductsSold.length > 0 ? `
      <div class="section page-break">
        <div class="section-title">PRODUITS VENDUS ${allProductsSold.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${allProductsSold.length} - Export Excel pour la liste complète)` : `(${allProductsSold.length})`}</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Produit</th>
              <th>Catégorie</th>
              <th>Qté</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${allProductsSold.slice(0, PDF_MAX_ROWS).map(item => `
              <tr>
                <td>${item.sale_date || '-'}</td>
                <td>${item.name || 'Produit'}</td>
                <td>${item.category || '-'}</td>
                <td>${item.quantity || 0}</td>
                <td class="amount">${formatCurrency(item.total)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="3">TOTAL (tous les ${allProductsSold.length})</td>
              <td>${allProductsSold.reduce((sum, p) => sum + (p.quantity || 0), 0)}</td>
              <td class="amount">${formatCurrency(allProductsSold.reduce((sum, p) => sum + (p.total || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Ventes par Heure -->
      ${salesByHour.length > 0 ? `
      <div class="section">
        <div class="section-title">VENTES PAR HEURE</div>
        <table>
          <thead>
            <tr>
              <th>Heure</th>
              <th>Commandes</th>
              <th>Montant</th>
            </tr>
          </thead>
          <tbody>
            ${salesByHour.map(item => `
              <tr>
                <td>${String(item.hour).padStart(2, '0')}h</td>
                <td>${item.orders || item.orders_count || 0}</td>
                <td class="amount">${formatCurrency(item.revenue || item.total)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Ventes par Jour -->
      ${salesByDay.length > 0 ? `
      <div class="section">
        <div class="section-title">VENTES PAR JOUR DE LA SEMAINE</div>
        <table>
          <thead>
            <tr>
              <th>Jour</th>
              <th>Commandes</th>
              <th>Montant</th>
            </tr>
          </thead>
          <tbody>
            ${salesByDay.map(item => `
              <tr>
                <td>${item.day_name || dayNames[item.dayOfWeek] || '-'}</td>
                <td>${item.orders || item.orders_count || 0}</td>
                <td class="amount">${formatCurrency(item.revenue || item.total)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Commandes Servies (limité pour PDF) -->
      ${servedOrders.length > 0 ? `
      <div class="section page-break">
        <div class="section-title">COMMANDES SERVIES ${servedOrders.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${servedOrders.length} - Export Excel pour la liste complète)` : `(${servedOrders.length})`}</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Table</th>
              <th>Serveur</th>
              <th>Type</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${servedOrders.slice(0, PDF_MAX_ROWS).map(order => `
              <tr>
                <td>${formatDateTime(order.created_at)}</td>
                <td>${order.table_name || '-'}</td>
                <td>${order.server_name || '-'}</td>
                <td>${order.order_type === 'dine_in' ? 'Sur place' : order.order_type === 'takeaway' ? 'À emporter' : order.order_type === 'delivery' ? 'Livraison' : 'Sur place'}</td>
                <td class="amount">${formatCurrency(order.total_amount)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="4">TOTAL (${servedOrders.length} commandes)</td>
              <td class="amount">${formatCurrency(servedOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Commandes Annulées (limité pour PDF) -->
      ${cancelledOrders.length > 0 ? `
      <div class="section">
        <div class="section-title" style="background: ${COLORS.danger};">COMMANDES ANNULÉES ${cancelledOrders.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${cancelledOrders.length})` : `(${cancelledOrders.length})`} - NON COMPTABILISÉES</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Table</th>
              <th>Serveur</th>
              <th>Type</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${cancelledOrders.slice(0, PDF_MAX_ROWS).map(order => `
              <tr>
                <td>${formatDateTime(order.created_at)}</td>
                <td>${order.table_name || '-'}</td>
                <td>${order.server_name || '-'}</td>
                <td>${order.order_type === 'dine_in' ? 'Sur place' : order.order_type === 'takeaway' ? 'À emporter' : order.order_type === 'delivery' ? 'Livraison' : 'Sur place'}</td>
                <td class="amount">${formatCurrency(order.total_amount)}</td>
              </tr>
            `).join('')}
            <tr class="total-row" style="background: ${COLORS.danger} !important;">
              <td colspan="4">TOTAL NON COMPTABILISÉ (${cancelledOrders.length})</td>
              <td class="amount">${formatCurrency(totalCancelled)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <div class="footer">
        Document généré automatiquement par ServeurPro | ${formatDateTime(Date.now())}
      </div>
    </body>
    </html>
  `;
};

const generateSalesExcel = async (data, periodLabel, fileName) => {
  const summary = data?.summary || {};
  const salesByType = data?.salesByType || [];
  const salesByCategory = data?.salesByCategory || [];
  const topProducts = data?.topProducts || [];
  const allProductsSold = data?.allProductsSold || [];
  const ordersList = data?.ordersList || [];
  const salesByHour = data?.salesByHour || [];
  const salesByDay = data?.salesByDay || [];

  const servedOrders = ordersList.filter(o => o.status === 'served');
  const cancelledOrders = ordersList.filter(o => o.status === 'cancelled');

  const wb = XLSX.utils.book_new();

  // Feuille Résumé
  const summaryData = [
    ['RAPPORT DES VENTES'],
    ['Période:', periodLabel],
    ['Généré le:', formatDateTime(Date.now())],
    [],
    ['INDICATEURS CLÉS'],
    ['Chiffre d\'Affaires', summary.totalRevenue || 0],
    ['Commandes', summary.totalOrders || 0],
    ['Panier Moyen', summary.averageOrder || 0],
    ['Tables Servies', summary.tablesServed || 0],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Résumé');

  // Feuille Ventes par Type
  if (salesByType.length > 0) {
    const typeData = [
      ['VENTES PAR TYPE'],
      ['Type', 'Commandes', 'Montant'],
      ...salesByType.map(i => [i.type || 'Sur place', i.count || 0, i.amount || i.total || 0]),
      ['TOTAL', salesByType.reduce((s, i) => s + (i.count || 0), 0), salesByType.reduce((s, i) => s + (i.amount || i.total || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(typeData), 'Par Type');
  }

  // Feuille Ventes par Catégorie
  if (salesByCategory.length > 0) {
    const catData = [
      ['VENTES PAR CATÉGORIE'],
      ['Catégorie', 'Articles', 'Montant'],
      ...salesByCategory.map(i => [i.category || 'Sans catégorie', i.count || 0, i.amount || i.total || 0]),
      ['TOTAL', salesByCategory.reduce((s, i) => s + (i.count || 0), 0), salesByCategory.reduce((s, i) => s + (i.amount || i.total || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(catData), 'Par Catégorie');
  }

  // Feuille Top Produits
  if (topProducts.length > 0) {
    const topData = [
      ['TOP PRODUITS'],
      ['Rang', 'Produit', 'Quantité', 'Revenus'],
      ...topProducts.map((i, idx) => [idx + 1, i.name || 'Produit', i.quantity || i.quantity_sold || 0, i.revenue || i.total_revenue || 0]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(topData), 'Top Produits');
  }

  // Feuille Tous les Produits
  if (allProductsSold.length > 0) {
    const allData = [
      ['TOUS LES PRODUITS VENDUS'],
      ['Date', 'Produit', 'Catégorie', 'Quantité', 'Prix Unit.', 'Total'],
      ...allProductsSold.map(i => [i.sale_date || '-', i.name || 'Produit', i.category || '-', i.quantity || 0, i.unit_price || 0, i.total || 0]),
      ['TOTAL', '', '', allProductsSold.reduce((s, i) => s + (i.quantity || 0), 0), '', allProductsSold.reduce((s, i) => s + (i.total || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(allData), 'Tous Produits');
  }

  // Feuille Ventes par Heure
  if (salesByHour.length > 0) {
    const hourData = [
      ['VENTES PAR HEURE'],
      ['Heure', 'Commandes', 'Montant'],
      ...salesByHour.map(i => [`${String(i.hour).padStart(2, '0')}h`, i.orders || i.orders_count || 0, i.revenue || i.total || 0]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(hourData), 'Par Heure');
  }

  // Feuille Commandes Servies
  if (servedOrders.length > 0) {
    const ordersData = [
      ['COMMANDES SERVIES'],
      ['Date', 'Table', 'Serveur', 'Type', 'Total'],
      ...servedOrders.map(o => [formatDateTime(o.created_at), o.table_name || '-', o.server_name || '-', o.order_type || 'Sur place', o.total_amount || 0]),
      ['TOTAL', '', '', servedOrders.length + ' cmd', servedOrders.reduce((s, o) => s + (o.total_amount || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ordersData), 'Commandes');
  }

  // Feuille Commandes Annulées
  if (cancelledOrders.length > 0) {
    const cancelledData = [
      ['COMMANDES ANNULÉES - NON COMPTABILISÉES'],
      ['Date', 'Table', 'Serveur', 'Type', 'Total'],
      ...cancelledOrders.map(o => [formatDateTime(o.created_at), o.table_name || '-', o.server_name || '-', o.order_type || 'Sur place', o.total_amount || 0]),
      ['TOTAL NON COMPTABILISÉ', '', '', cancelledOrders.length + ' cmd', cancelledOrders.reduce((s, o) => s + (o.total_amount || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cancelledData), 'Annulées');
  }

  return await saveExcelFile(wb, fileName);
};

// ============================================
// EXPORT FINANCE - VERSION COMPLÈTE
// ============================================

export const exportFinanceReport = async (data, period, format = 'pdf', currency = 'GNF') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Finance_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    const html = generateFinancePDFHtml(data, periodLabel, currency);
    return await generatePDF(html, fileName);
  } else {
    return await generateFinanceExcel(data, periodLabel, fileName, currency);
  }
};

const generateFinancePDFHtml = (data, periodLabel, currency = 'GNF') => {
  // Formatter local avec la devise
  const fmt = (amount) => formatCurrency(amount, currency);
  const summary = data?.summary || {};
  const paymentsByMethod = data?.paymentsByMethod || [];
  const paymentsList = data?.paymentsList || [];
  const tips = data?.tips || [];
  const expensesByCategory = data?.expensesByCategory || [];
  const expensesList = data?.expensesList || [];
  const cashMovementsList = data?.cashMovementsList || [];
  const cashFlow = data?.cashFlow;

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      ${generatePDFStyles()}
    </head>
    <body>
      <div class="header">
        <h1>RAPPORT FINANCIER COMPLET</h1>
        <div class="subtitle">Analyse complète des finances</div>
        <div class="period">Période: ${periodLabel} | Généré le ${formatDateTime(Date.now())}</div>
      </div>

      <!-- KPIs -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-value amount-positive">${formatCurrency(summary.totalRevenue)}</div>
          <div class="kpi-label">Revenus</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value amount-negative">${formatCurrency(summary.totalExpenses)}</div>
          <div class="kpi-label">Dépenses</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value" style="color: ${(summary.netProfit || 0) >= 0 ? COLORS.success : COLORS.danger}">${formatCurrency(summary.netProfit)}</div>
          <div class="kpi-label">Bénéfice Net</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${formatCurrency(summary.cashBalance)}</div>
          <div class="kpi-label">Solde Caisse</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${formatCurrency(summary.totalTips)}</div>
          <div class="kpi-label">Pourboires</div>
        </div>
      </div>

      <!-- Flux de Trésorerie -->
      ${cashFlow ? `
      <div class="section">
        <div class="section-title">FLUX DE TRÉSORERIE</div>
        <table>
          <tr><td>Solde Initial</td><td class="amount">${formatCurrency(cashFlow.openingBalance)}</td></tr>
          <tr><td>Encaissements</td><td class="amount amount-positive">+${formatCurrency(cashFlow.totalIn)}</td></tr>
          <tr><td>Décaissements</td><td class="amount amount-negative">-${formatCurrency(cashFlow.totalOut)}</td></tr>
          <tr class="total-row"><td>Solde Final</td><td class="amount">${formatCurrency(cashFlow.closingBalance)}</td></tr>
        </table>
      </div>
      ` : ''}

      <!-- Paiements par Méthode -->
      ${paymentsByMethod.length > 0 ? `
      <div class="section">
        <div class="section-title">PAIEMENTS PAR MÉTHODE</div>
        <table>
          <thead>
            <tr>
              <th>Méthode</th>
              <th>Transactions</th>
              <th>Montant</th>
            </tr>
          </thead>
          <tbody>
            ${paymentsByMethod.map(item => `
              <tr>
                <td>${item.method || 'Espèces'}</td>
                <td>${item.count || 0}</td>
                <td class="amount">${formatCurrency(item.amount)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td>TOTAL</td>
              <td>${paymentsByMethod.reduce((sum, i) => sum + (i.count || 0), 0)}</td>
              <td class="amount">${formatCurrency(paymentsByMethod.reduce((sum, i) => sum + (i.amount || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Liste des Paiements (limité pour PDF) -->
      ${paymentsList.length > 0 ? `
      <div class="section">
        <div class="section-title">DÉTAIL DES PAIEMENTS ${paymentsList.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${paymentsList.length} - Export Excel pour la liste complète)` : `(${paymentsList.length})`}</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Méthode</th>
              <th>Commande</th>
              <th>Montant</th>
            </tr>
          </thead>
          <tbody>
            ${paymentsList.slice(0, PDF_MAX_ROWS).map(p => `
              <tr>
                <td>${formatDateTime(p.created_at)}</td>
                <td>${p.payment_method || 'Espèces'}</td>
                <td>${p.order_id ? '#' + p.order_id.slice(-6) : '-'}</td>
                <td class="amount">${formatCurrency(p.amount)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="3">TOTAL (${paymentsList.length} paiements)</td>
              <td class="amount">${formatCurrency(paymentsList.reduce((sum, p) => sum + (p.amount || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Pourboires par Serveur -->
      ${tips.length > 0 ? `
      <div class="section">
        <div class="section-title">POURBOIRES PAR SERVEUR</div>
        <table>
          <thead>
            <tr>
              <th>Serveur</th>
              <th>Commandes</th>
              <th>Total Pourboires</th>
            </tr>
          </thead>
          <tbody>
            ${tips.map(t => `
              <tr>
                <td>${t.server_name || 'Serveur'}</td>
                <td>${t.count || 0}</td>
                <td class="amount">${formatCurrency(t.total_tips)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td>TOTAL</td>
              <td>${tips.reduce((sum, t) => sum + (t.count || 0), 0)}</td>
              <td class="amount">${formatCurrency(tips.reduce((sum, t) => sum + (t.total_tips || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Dépenses par Catégorie -->
      ${expensesByCategory.length > 0 ? `
      <div class="section page-break">
        <div class="section-title">DÉPENSES PAR CATÉGORIE</div>
        <table>
          <thead>
            <tr>
              <th>Catégorie</th>
              <th>Opérations</th>
              <th>Montant</th>
            </tr>
          </thead>
          <tbody>
            ${expensesByCategory.map(item => `
              <tr>
                <td>${item.category || 'Sans catégorie'}</td>
                <td>${item.count || 0}</td>
                <td class="amount">${formatCurrency(item.amount)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td>TOTAL</td>
              <td>${expensesByCategory.reduce((sum, i) => sum + (i.count || 0), 0)}</td>
              <td class="amount">${formatCurrency(expensesByCategory.reduce((sum, i) => sum + (i.amount || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Liste des Dépenses (limité pour PDF) -->
      ${expensesList.length > 0 ? `
      <div class="section">
        <div class="section-title">DÉTAIL DES DÉPENSES ${expensesList.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${expensesList.length} - Export Excel pour la liste complète)` : `(${expensesList.length})`}</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Catégorie</th>
              <th>Description</th>
              <th>Montant</th>
            </tr>
          </thead>
          <tbody>
            ${expensesList.slice(0, PDF_MAX_ROWS).map(e => `
              <tr>
                <td>${formatDateTime(e.created_at)}</td>
                <td>${e.category || '-'}</td>
                <td>${e.description || '-'}</td>
                <td class="amount amount-negative">${formatCurrency(e.amount)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="3">TOTAL (${expensesList.length} dépenses)</td>
              <td class="amount">${formatCurrency(expensesList.reduce((sum, e) => sum + (e.amount || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Mouvements de Caisse (limité pour PDF) -->
      ${cashMovementsList.length > 0 ? `
      <div class="section">
        <div class="section-title">MOUVEMENTS DE CAISSE ${cashMovementsList.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${cashMovementsList.length} - Export Excel pour la liste complète)` : `(${cashMovementsList.length})`}</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Description</th>
              <th>Montant</th>
              <th>Solde</th>
            </tr>
          </thead>
          <tbody>
            ${cashMovementsList.slice(0, PDF_MAX_ROWS).map(m => `
              <tr>
                <td>${formatDateTime(m.created_at)}</td>
                <td><span class="badge ${m.type === 'deposit' ? 'badge-success' : 'badge-danger'}">${m.type === 'deposit' ? 'Dépôt' : 'Retrait'}</span></td>
                <td>${m.description || '-'}</td>
                <td class="amount ${m.type === 'deposit' ? 'amount-positive' : 'amount-negative'}">${m.type === 'deposit' ? '+' : '-'}${formatCurrency(Math.abs(m.amount))}</td>
                <td class="amount">${formatCurrency(m.balance)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ` : ''}

      <div class="footer">
        Document généré automatiquement par ServeurPro | ${formatDateTime(Date.now())}
      </div>
    </body>
    </html>
  `;
};

const generateFinanceExcel = async (data, periodLabel, fileName) => {
  const summary = data?.summary || {};
  const paymentsByMethod = data?.paymentsByMethod || [];
  const paymentsList = data?.paymentsList || [];
  const tips = data?.tips || [];
  const expensesByCategory = data?.expensesByCategory || [];
  const expensesList = data?.expensesList || [];
  const cashMovementsList = data?.cashMovementsList || [];

  const wb = XLSX.utils.book_new();

  // Feuille Résumé
  const summaryData = [
    ['RAPPORT FINANCIER'],
    ['Période:', periodLabel],
    ['Généré le:', formatDateTime(Date.now())],
    [],
    ['INDICATEURS CLÉS'],
    ['Revenus', summary.totalRevenue || 0],
    ['Dépenses', summary.totalExpenses || 0],
    ['Bénéfice Net', summary.netProfit || 0],
    ['Solde Caisse', summary.cashBalance || 0],
    ['Pourboires', summary.totalTips || 0],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryData), 'Résumé');

  // Feuille Paiements par Méthode
  if (paymentsByMethod.length > 0) {
    const payData = [
      ['PAIEMENTS PAR MÉTHODE'],
      ['Méthode', 'Transactions', 'Montant'],
      ...paymentsByMethod.map(i => [i.method || 'Espèces', i.count || 0, i.amount || 0]),
      ['TOTAL', paymentsByMethod.reduce((s, i) => s + (i.count || 0), 0), paymentsByMethod.reduce((s, i) => s + (i.amount || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(payData), 'Par Méthode');
  }

  // Feuille Tous les Paiements
  if (paymentsList.length > 0) {
    const allPayData = [
      ['TOUS LES PAIEMENTS'],
      ['Date', 'Méthode', 'Commande', 'Montant'],
      ...paymentsList.map(p => [formatDateTime(p.created_at), p.payment_method || 'Espèces', p.order_id || '-', p.amount || 0]),
      ['TOTAL', '', '', paymentsList.reduce((s, p) => s + (p.amount || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(allPayData), 'Paiements');
  }

  // Feuille Pourboires
  if (tips.length > 0) {
    const tipsData = [
      ['POURBOIRES PAR SERVEUR'],
      ['Serveur', 'Commandes', 'Total'],
      ...tips.map(t => [t.server_name || 'Serveur', t.count || 0, t.total_tips || 0]),
      ['TOTAL', tips.reduce((s, t) => s + (t.count || 0), 0), tips.reduce((s, t) => s + (t.total_tips || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tipsData), 'Pourboires');
  }

  // Feuille Dépenses par Catégorie
  if (expensesByCategory.length > 0) {
    const expCatData = [
      ['DÉPENSES PAR CATÉGORIE'],
      ['Catégorie', 'Opérations', 'Montant'],
      ...expensesByCategory.map(i => [i.category || 'Sans catégorie', i.count || 0, i.amount || 0]),
      ['TOTAL', expensesByCategory.reduce((s, i) => s + (i.count || 0), 0), expensesByCategory.reduce((s, i) => s + (i.amount || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(expCatData), 'Dépenses Cat');
  }

  // Feuille Toutes les Dépenses
  if (expensesList.length > 0) {
    const allExpData = [
      ['TOUTES LES DÉPENSES'],
      ['Date', 'Catégorie', 'Description', 'Montant'],
      ...expensesList.map(e => [formatDateTime(e.created_at), e.category || '-', e.description || '-', e.amount || 0]),
      ['TOTAL', '', '', expensesList.reduce((s, e) => s + (e.amount || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(allExpData), 'Dépenses');
  }

  // Feuille Mouvements Caisse
  if (cashMovementsList.length > 0) {
    const cashData = [
      ['MOUVEMENTS DE CAISSE'],
      ['Date', 'Type', 'Description', 'Montant', 'Solde'],
      ...cashMovementsList.map(m => [formatDateTime(m.created_at), m.type || '-', m.description || '-', m.amount || 0, m.balance || 0]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cashData), 'Caisse');
  }

  return await saveExcelFile(wb, fileName);
};

// ============================================
// EXPORT PERSONNEL - VERSION COMPLÈTE
// ============================================

export const exportStaffReport = async (data, period, format = 'pdf', currency = 'GNF') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Personnel_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    const html = generateStaffPDFHtml(data, periodLabel, currency);
    return await generatePDF(html, fileName);
  } else {
    return await generateStaffExcel(data, periodLabel, fileName, currency);
  }
};

const generateStaffPDFHtml = (data, periodLabel, currency = 'GNF') => {
  // Formatter local avec la devise
  const fmt = (amount) => formatCurrency(amount, currency);
  const summary = data?.summary || {};
  const staff = data?.staff || [];

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      ${generatePDFStyles()}
    </head>
    <body>
      <div class="header">
        <h1>RAPPORT PERFORMANCE PERSONNEL</h1>
        <div class="subtitle">Analyse des performances de l'équipe</div>
        <div class="period">Période: ${periodLabel} | Généré le ${formatDateTime(Date.now())}</div>
      </div>

      <!-- KPIs -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-value">${summary.totalStaff || 0}</div>
          <div class="kpi-label">Personnel Total</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${summary.activeStaff || 0}</div>
          <div class="kpi-label">Personnel Actif</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${summary.totalOrders || 0}</div>
          <div class="kpi-label">Commandes</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${formatCurrency(summary.totalRevenue)}</div>
          <div class="kpi-label">CA Généré</div>
        </div>
      </div>

      <!-- Classement Personnel -->
      ${staff.length > 0 ? `
      <div class="section">
        <div class="section-title">CLASSEMENT PERFORMANCE COMPLET</div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Employé</th>
              <th>Rôle</th>
              <th>Commandes</th>
              <th>CA Généré</th>
              <th>Moy/Cmd</th>
            </tr>
          </thead>
          <tbody>
            ${staff.sort((a, b) => (b.total_revenue || 0) - (a.total_revenue || 0)).map((member, index) => `
              <tr>
                <td>${index < 3 ? ['🥇', '🥈', '🥉'][index] : index + 1}</td>
                <td><strong>${member.full_name || member.username || 'Employé'}</strong></td>
                <td><span class="badge badge-success">${member.role || 'Staff'}</span></td>
                <td>${member.orders_count || 0}</td>
                <td class="amount">${formatCurrency(member.total_revenue)}</td>
                <td class="amount">${formatCurrency((member.total_revenue || 0) / Math.max(member.orders_count || 1, 1))}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="3">TOTAL ÉQUIPE</td>
              <td>${staff.reduce((sum, m) => sum + (m.orders_count || 0), 0)}</td>
              <td class="amount">${formatCurrency(staff.reduce((sum, m) => sum + (m.total_revenue || 0), 0))}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : '<p>Aucune donnée de performance disponible</p>'}

      <div class="footer">
        Document généré automatiquement par ServeurPro | ${formatDateTime(Date.now())}
      </div>
    </body>
    </html>
  `;
};

const generateStaffExcel = async (data, periodLabel, fileName) => {
  const summary = data?.summary || {};
  const staff = data?.staff || [];

  const wb = XLSX.utils.book_new();

  // Feuille Résumé
  const summaryData = [
    ['RAPPORT PERFORMANCE PERSONNEL'],
    ['Période:', periodLabel],
    ['Généré le:', formatDateTime(Date.now())],
    [],
    ['INDICATEURS CLÉS'],
    ['Personnel Total', summary.totalStaff || 0],
    ['Personnel Actif', summary.activeStaff || 0],
    ['Commandes', summary.totalOrders || 0],
    ['CA Généré', summary.totalRevenue || 0],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryData), 'Résumé');

  // Feuille Classement
  if (staff.length > 0) {
    const staffData = [
      ['CLASSEMENT PERFORMANCE'],
      ['Rang', 'Employé', 'Rôle', 'Commandes', 'CA Généré', 'Moyenne/Commande'],
      ...staff.sort((a, b) => (b.total_revenue || 0) - (a.total_revenue || 0))
        .map((m, idx) => [
          idx + 1,
          m.full_name || m.username || 'Employé',
          m.role || 'Staff',
          m.orders_count || 0,
          m.total_revenue || 0,
          Math.round((m.total_revenue || 0) / Math.max(m.orders_count || 1, 1))
        ]),
      ['TOTAL', '', '', staff.reduce((s, m) => s + (m.orders_count || 0), 0), staff.reduce((s, m) => s + (m.total_revenue || 0), 0), ''],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(staffData), 'Classement');
  }

  return await saveExcelFile(wb, fileName);
};

// ============================================
// EXPORT STOCK - VERSION COMPLÈTE
// ============================================

export const exportStockReport = async (data, period, format = 'pdf', currency = 'GNF') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Stock_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    const html = generateStockPDFHtml(data, periodLabel, currency);
    return await generatePDF(html, fileName);
  } else {
    return await generateStockExcel(data, periodLabel, fileName, currency);
  }
};

const generateStockPDFHtml = (data, periodLabel, currency = 'GNF') => {
  // Formatter local avec la devise
  const fmt = (amount) => formatCurrency(amount, currency);
  const summary = data?.summary || {};
  const stockCash = data?.stockCash;
  const inventory = data?.inventory || [];
  const purchases = data?.purchases || [];
  const purchaseItems = data?.purchaseItems || [];
  const outputs = data?.outputs || [];
  const outputItems = data?.outputItems || [];
  const waste = data?.waste || [];
  const movements = data?.movements || [];
  const lowStockItems = data?.lowStockItems || [];

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      ${generatePDFStyles()}
    </head>
    <body>
      <div class="header">
        <h1>RAPPORT STOCK & INVENTAIRE COMPLET</h1>
        <div class="subtitle">État des stocks, mouvements et opérations</div>
        <div class="period">Période: ${periodLabel} | Généré le ${formatDateTime(Date.now())}</div>
      </div>

      <!-- KPIs -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-value">${summary.totalIngredients || 0}</div>
          <div class="kpi-label">Ingrédients</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value" style="color: ${COLORS.warning}">${summary.lowStockCount || 0}</div>
          <div class="kpi-label">Stock Bas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value" style="color: ${COLORS.danger}">${summary.outOfStockCount || 0}</div>
          <div class="kpi-label">Ruptures</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${formatCurrency(summary.totalValue)}</div>
          <div class="kpi-label">Valeur Stock</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${formatCurrency(summary.totalPurchases)}</div>
          <div class="kpi-label">Total Achats</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${formatCurrency(summary.totalWaste)}</div>
          <div class="kpi-label">Total Pertes</div>
        </div>
      </div>

      <!-- Caisse Stock -->
      ${stockCash ? `
      <div class="section">
        <div class="section-title">CAISSE STOCK</div>
        <table>
          <tr><td>Solde Actuel</td><td class="amount">${formatCurrency(stockCash.balance)}</td></tr>
          <tr><td>Total Dépôts</td><td class="amount amount-positive">+${formatCurrency(stockCash.totalDeposits)}</td></tr>
          <tr><td>Total Dépenses</td><td class="amount amount-negative">-${formatCurrency(stockCash.totalExpenses)}</td></tr>
        </table>
      </div>
      ` : ''}

      <!-- Alertes Stock Bas -->
      ${lowStockItems.length > 0 ? `
      <div class="section">
        <div class="section-title" style="background: ${COLORS.warning};">⚠️ ALERTES STOCK BAS (${lowStockItems.length})</div>
        <table>
          <thead>
            <tr>
              <th>Ingrédient</th>
              <th>Stock Actuel</th>
              <th>Seuil Min</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            ${lowStockItems.map(item => `
              <tr>
                <td>${item.name || 'Ingrédient'}</td>
                <td>${item.current_stock ?? item.quantity ?? 0} ${item.unit || ''}</td>
                <td>${item.min_stock_level ?? item.min_stock ?? item.min_quantity ?? 0} ${item.unit || ''}</td>
                <td><span class="badge ${(item.current_stock ?? item.quantity ?? 0) <= 0 ? 'badge-danger' : 'badge-warning'}">${(item.current_stock ?? item.quantity ?? 0) <= 0 ? 'RUPTURE' : 'BAS'}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Inventaire (limité pour PDF) -->
      ${inventory.length > 0 ? `
      <div class="section page-break">
        <div class="section-title">INVENTAIRE ${inventory.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${inventory.length} - Export Excel pour la liste complète)` : `(${inventory.length} ingrédients)`}</div>
        <table>
          <thead>
            <tr>
              <th>Ingrédient</th>
              <th>Stock</th>
              <th>Seuil Min</th>
              <th>Coût Unit.</th>
              <th>Valeur</th>
            </tr>
          </thead>
          <tbody>
            ${inventory.slice(0, PDF_MAX_ROWS).map(item => `
              <tr>
                <td>${item.name || 'Ingrédient'}</td>
                <td>${item.current_stock ?? 0} ${item.unit || ''}</td>
                <td>${item.min_stock_level ?? 0} ${item.unit || ''}</td>
                <td class="amount">${formatCurrency(item.cost_per_unit)}</td>
                <td class="amount">${formatCurrency(item.total_value || (item.current_stock * item.cost_per_unit))}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="4">VALEUR TOTALE (${inventory.length} ingrédients)</td>
              <td class="amount">${formatCurrency(inventory.reduce((sum, i) => sum + (i.total_value || (i.current_stock * i.cost_per_unit) || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Achats (limité pour PDF) -->
      ${purchases.length > 0 ? `
      <div class="section">
        <div class="section-title">ACHATS STOCK ${purchases.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${purchases.length})` : `(${purchases.length})`}</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Référence</th>
              <th>Fournisseur</th>
              <th>Statut</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${purchases.slice(0, PDF_MAX_ROWS).map(p => `
              <tr>
                <td>${formatDateTime(p.created_at)}</td>
                <td>${p.reference || '-'}</td>
                <td>${p.supplier || '-'}</td>
                <td><span class="badge ${p.status === 'validated' ? 'badge-success' : 'badge-warning'}">${p.status || 'pending'}</span></td>
                <td class="amount">${formatCurrency(p.total_amount)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="4">TOTAL (${purchases.length} achats)</td>
              <td class="amount">${formatCurrency(purchases.reduce((sum, p) => sum + (p.total_amount || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Détail Achats (limité pour PDF) -->
      ${purchaseItems.length > 0 ? `
      <div class="section">
        <div class="section-title">DÉTAIL DES ACHATS ${purchaseItems.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${purchaseItems.length} - Export Excel pour complet)` : `(${purchaseItems.length} articles)`}</div>
        <table>
          <thead>
            <tr>
              <th>Ingrédient</th>
              <th>Qté</th>
              <th>Prix Unit.</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${purchaseItems.slice(0, PDF_MAX_ROWS).map(item => `
              <tr>
                <td>${item.ingredient_name || item.name || 'Article'}</td>
                <td>${item.quantity || 0} ${item.unit || ''}</td>
                <td class="amount">${formatCurrency(item.unit_price)}</td>
                <td class="amount">${formatCurrency(item.total_price || (item.quantity * item.unit_price))}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="3">TOTAL (${purchaseItems.length} articles)</td>
              <td class="amount">${formatCurrency(purchaseItems.reduce((sum, i) => sum + (i.total_price || (i.quantity * i.unit_price) || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Sorties Stock (limité pour PDF) -->
      ${outputs.length > 0 ? `
      <div class="section page-break">
        <div class="section-title">SORTIES STOCK ${outputs.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${outputs.length})` : `(${outputs.length})`}</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Référence</th>
              <th>Motif</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            ${outputs.slice(0, PDF_MAX_ROWS).map(o => `
              <tr>
                <td>${formatDateTime(o.created_at)}</td>
                <td>${o.reference || '-'}</td>
                <td>${o.reason || '-'}</td>
                <td><span class="badge ${o.status === 'validated' ? 'badge-success' : 'badge-warning'}">${o.status || 'pending'}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Pertes & Gaspillage (limité pour PDF) -->
      ${waste.length > 0 ? `
      <div class="section">
        <div class="section-title" style="background: ${COLORS.danger};">PERTES & GASPILLAGE ${waste.length > PDF_MAX_ROWS ? `(Top ${PDF_MAX_ROWS} sur ${waste.length})` : `(${waste.length})`}</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Ingrédient</th>
              <th>Qté</th>
              <th>Raison</th>
              <th>Valeur Perdue</th>
            </tr>
          </thead>
          <tbody>
            ${waste.slice(0, PDF_MAX_ROWS).map(w => `
              <tr>
                <td>${formatDateTime(w.created_at)}</td>
                <td>${w.ingredient_name || w.name || 'Ingrédient'}</td>
                <td>${Math.abs(w.quantity || 0)} ${w.unit || ''}</td>
                <td>${w.reason || w.notes || '-'}</td>
                <td class="amount amount-negative">${formatCurrency(w.total_value || (Math.abs(w.quantity) * (w.cost_per_unit || 0)))}</td>
              </tr>
            `).join('')}
            <tr class="total-row" style="background: ${COLORS.danger} !important;">
              <td colspan="4">TOTAL PERTES</td>
              <td class="amount">${formatCurrency(waste.reduce((sum, w) => sum + (w.total_value || (Math.abs(w.quantity) * (w.cost_per_unit || 0)) || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Mouvements Stock -->
      ${movements.length > 0 ? `
      <div class="section">
        <div class="section-title">MOUVEMENTS STOCK (${movements.length})</div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Ingrédient</th>
              <th>Type</th>
              <th>Qté</th>
              <th>Stock Après</th>
            </tr>
          </thead>
          <tbody>
            ${movements.slice(0, 100).map(m => `
              <tr>
                <td>${formatDateTime(m.created_at)}</td>
                <td>${m.ingredient_name || m.name || 'Ingrédient'}</td>
                <td><span class="badge ${m.type === 'in' ? 'badge-success' : m.type === 'out' ? 'badge-warning' : 'badge-danger'}">${m.type === 'in' ? 'Entrée' : m.type === 'out' ? 'Sortie' : m.type || '-'}</span></td>
                <td class="${m.type === 'in' ? 'amount-positive' : 'amount-negative'}">${m.type === 'in' ? '+' : '-'}${Math.abs(m.quantity || 0)}</td>
                <td>${m.stock_after ?? '-'}</td>
              </tr>
            `).join('')}
            ${movements.length > 100 ? `<tr><td colspan="5" style="text-align: center; font-style: italic;">... et ${movements.length - 100} autres mouvements</td></tr>` : ''}
          </tbody>
        </table>
      </div>
      ` : ''}

      <div class="footer">
        Document généré automatiquement par ServeurPro | ${formatDateTime(Date.now())}
      </div>
    </body>
    </html>
  `;
};

const generateStockExcel = async (data, periodLabel, fileName) => {
  const summary = data?.summary || {};
  const inventory = data?.inventory || [];
  const purchases = data?.purchases || [];
  const purchaseItems = data?.purchaseItems || [];
  const outputs = data?.outputs || [];
  const waste = data?.waste || [];
  const movements = data?.movements || [];
  const lowStockItems = data?.lowStockItems || [];

  const wb = XLSX.utils.book_new();

  // Feuille Résumé
  const summaryData = [
    ['RAPPORT STOCK & INVENTAIRE'],
    ['Période:', periodLabel],
    ['Généré le:', formatDateTime(Date.now())],
    [],
    ['INDICATEURS CLÉS'],
    ['Ingrédients', summary.totalIngredients || 0],
    ['Stock Bas', summary.lowStockCount || 0],
    ['Ruptures', summary.outOfStockCount || 0],
    ['Valeur Stock', summary.totalValue || 0],
    ['Total Achats', summary.totalPurchases || 0],
    ['Total Sorties', summary.totalOutputs || 0],
    ['Total Pertes', summary.totalWaste || 0],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryData), 'Résumé');

  // Feuille Inventaire
  if (inventory.length > 0) {
    const invData = [
      ['INVENTAIRE COMPLET'],
      ['Ingrédient', 'Stock', 'Seuil Min', 'Unité', 'Coût Unit.', 'Valeur'],
      ...inventory.map(i => [i.name, i.current_stock || 0, i.min_stock_level || 0, i.unit || '', i.cost_per_unit || 0, i.total_value || 0]),
      ['TOTAL', '', '', '', '', inventory.reduce((s, i) => s + (i.total_value || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(invData), 'Inventaire');
  }

  // Feuille Alertes
  if (lowStockItems.length > 0) {
    const alertData = [
      ['ALERTES STOCK BAS'],
      ['Ingrédient', 'Stock Actuel', 'Seuil Min', 'Unité', 'Statut'],
      ...lowStockItems.map(i => [i.name, i.current_stock ?? i.quantity ?? 0, i.min_stock_level ?? i.min_stock ?? 0, i.unit || '', (i.current_stock ?? i.quantity ?? 0) <= 0 ? 'RUPTURE' : 'BAS']),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(alertData), 'Alertes');
  }

  // Feuille Achats
  if (purchases.length > 0) {
    const purchData = [
      ['ACHATS STOCK'],
      ['Date', 'Référence', 'Fournisseur', 'Statut', 'Total'],
      ...purchases.map(p => [formatDateTime(p.created_at), p.reference || '-', p.supplier || '-', p.status || 'pending', p.total_amount || 0]),
      ['TOTAL', '', '', '', purchases.reduce((s, p) => s + (p.total_amount || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(purchData), 'Achats');
  }

  // Feuille Détail Achats
  if (purchaseItems.length > 0) {
    const itemsData = [
      ['DÉTAIL DES ACHATS'],
      ['Ingrédient', 'Quantité', 'Unité', 'Prix Unit.', 'Total'],
      ...purchaseItems.map(i => [i.ingredient_name || i.name || 'Article', i.quantity || 0, i.unit || '', i.unit_price || 0, i.total_price || 0]),
      ['TOTAL', '', '', '', purchaseItems.reduce((s, i) => s + (i.total_price || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(itemsData), 'Détail Achats');
  }

  // Feuille Pertes
  if (waste.length > 0) {
    const wasteData = [
      ['PERTES & GASPILLAGE'],
      ['Date', 'Ingrédient', 'Quantité', 'Raison', 'Valeur Perdue'],
      ...waste.map(w => [formatDateTime(w.created_at), w.ingredient_name || w.name || '-', Math.abs(w.quantity || 0), w.reason || w.notes || '-', w.total_value || 0]),
      ['TOTAL', '', '', '', waste.reduce((s, w) => s + (w.total_value || 0), 0)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(wasteData), 'Pertes');
  }

  // Feuille Mouvements
  if (movements.length > 0) {
    const movData = [
      ['MOUVEMENTS STOCK'],
      ['Date', 'Ingrédient', 'Type', 'Quantité', 'Stock Après'],
      ...movements.map(m => [formatDateTime(m.created_at), m.ingredient_name || m.name || '-', m.type || '-', m.quantity || 0, m.stock_after ?? '-']),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(movData), 'Mouvements');
  }

  return await saveExcelFile(wb, fileName);
};

// ============================================
// UTILITAIRES
// ============================================

const getPeriodLabel = (period) => {
  const labels = {
    today: "Aujourd'hui",
    yesterday: 'Hier',
    week: '7 derniers jours',
    month: '30 derniers jours',
    custom: 'Période personnalisée',
  };
  return labels[period] || period;
};

const generatePDF = async (html, fileName) => {
  try {
    const { uri } = await Print.printToFileAsync({
      html,
      base64: false,
    });

    // Partager le fichier
    if (await Sharing.isAvailableAsync()) {
      Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Partager ${fileName}`,
        UTI: 'com.adobe.pdf',
      }).catch(() => {});

      return { success: true, uri };
    }
    return { success: false, error: 'Partage non disponible' };
  } catch (error) {
    console.error('Erreur génération PDF:', error);
    return { success: false, error: error.message };
  }
};

const saveExcelFile = async (workbook, fileName) => {
  try {
    const wbout = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' });
    const uri = FileSystem.cacheDirectory + `${fileName}.xlsx`;

    await FileSystem.writeAsStringAsync(uri, wbout, {
      encoding: FileSystem.EncodingType.Base64,
    });

    if (await Sharing.isAvailableAsync()) {
      Sharing.shareAsync(uri, {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: `Partager ${fileName}`,
      }).catch(() => {});

      return { success: true, uri };
    }
    return { success: false, error: 'Partage non disponible' };
  } catch (error) {
    console.error('Erreur génération Excel:', error);
    return { success: false, error: error.message };
  }
};

export default {
  exportSalesReport,
  exportFinanceReport,
  exportStaffReport,
  exportStockReport,
};
