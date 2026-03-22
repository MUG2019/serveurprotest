/**
 * Report Export Utility - Génération PDF et Excel pour les rapports
 * Design moderne et professionnel inspiré des balance sheets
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

// Formater les nombres en monnaie
const formatCurrency = (amount) => {
  return new Intl.NumberFormat('fr-FR', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0) + ' F';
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
      font-size: 10px;
      color: ${COLORS.text};
      background: white;
      padding: 20px;
    }
    .header {
      background: linear-gradient(135deg, ${COLORS.primary} 0%, ${COLORS.secondary} 100%);
      color: white;
      padding: 20px;
      margin: -20px -20px 20px -20px;
    }
    .header h1 {
      font-size: 22px;
      font-weight: 600;
      margin-bottom: 5px;
    }
    .header .subtitle {
      font-size: 12px;
      opacity: 0.9;
    }
    .header .period {
      font-size: 11px;
      margin-top: 10px;
      opacity: 0.8;
    }
    .section {
      margin-bottom: 25px;
    }
    .section-title {
      background: ${COLORS.primary};
      color: white;
      padding: 10px 15px;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 0;
    }
    .kpi-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 15px;
      margin-bottom: 20px;
    }
    .kpi-card {
      flex: 1;
      min-width: 120px;
      background: ${COLORS.background};
      border: 1px solid ${COLORS.border};
      border-radius: 8px;
      padding: 15px;
      text-align: center;
    }
    .kpi-value {
      font-size: 18px;
      font-weight: 700;
      color: ${COLORS.primary};
      margin-bottom: 5px;
    }
    .kpi-label {
      font-size: 10px;
      color: ${COLORS.textLight};
      text-transform: uppercase;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9px;
    }
    th {
      background: ${COLORS.primary};
      color: white;
      padding: 10px 8px;
      text-align: left;
      font-weight: 600;
      font-size: 9px;
      text-transform: uppercase;
    }
    th:last-child, td:last-child {
      text-align: right;
    }
    td {
      padding: 8px;
      border-bottom: 1px solid ${COLORS.border};
    }
    tr:nth-child(even) {
      background: ${COLORS.background};
    }
    tr:hover {
      background: #EEF2FF;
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
      margin-top: 30px;
      padding-top: 15px;
      border-top: 2px solid ${COLORS.border};
      text-align: center;
      font-size: 9px;
      color: ${COLORS.textLight};
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 8px;
      font-weight: 600;
    }
    .badge-success { background: #D1FAE5; color: #065F46; }
    .badge-warning { background: #FEF3C7; color: #92400E; }
    .badge-danger { background: #FEE2E2; color: #991B1B; }
    .page-break { page-break-before: always; }
  </style>
`;

// ============================================
// EXPORT VENTES
// ============================================

export const exportSalesReport = async (data, period, format = 'pdf') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Ventes_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    const html = generateSalesPDFHtml(data, periodLabel);
    return await generatePDF(html, fileName);
  } else {
    return await generateSalesExcel(data, periodLabel, fileName);
  }
};

const generateSalesPDFHtml = (data, periodLabel) => {
  const summary = data?.summary || {};
  const salesByType = data?.salesByType || [];
  const salesByCategory = data?.salesByCategory || [];
  const topProducts = data?.topProducts || [];

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      ${generatePDFStyles()}
    </head>
    <body>
      <div class="header">
        <h1>RAPPORT DES VENTES</h1>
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
                <td>${item.type || 'Sur place'}</td>
                <td>${item.count || 0}</td>
                <td class="amount">${formatCurrency(item.amount)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td>TOTAL</td>
              <td>${salesByType.reduce((sum, i) => sum + (i.count || 0), 0)}</td>
              <td class="amount">${formatCurrency(salesByType.reduce((sum, i) => sum + (i.amount || 0), 0))}</td>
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
                <td class="amount">${formatCurrency(item.amount)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td>TOTAL</td>
              <td>${salesByCategory.reduce((sum, i) => sum + (i.count || 0), 0)}</td>
              <td class="amount">${formatCurrency(salesByCategory.reduce((sum, i) => sum + (i.amount || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      ` : ''}

      <!-- Top Produits -->
      ${topProducts.length > 0 ? `
      <div class="section">
        <div class="section-title">TOP 10 PRODUITS</div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Produit</th>
              <th>Quantité</th>
              <th>Revenus</th>
            </tr>
          </thead>
          <tbody>
            ${topProducts.slice(0, 10).map((item, index) => `
              <tr>
                <td>${index < 3 ? ['🥇', '🥈', '🥉'][index] : index + 1}</td>
                <td>${item.name || 'Produit'}</td>
                <td>${item.quantity || 0}</td>
                <td class="amount">${formatCurrency(item.revenue)}</td>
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

const generateSalesExcel = async (data, periodLabel, fileName) => {
  const summary = data?.summary || {};
  const salesByType = data?.salesByType || [];
  const salesByCategory = data?.salesByCategory || [];
  const topProducts = data?.topProducts || [];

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
      ...salesByType.map(i => [i.type || 'Sur place', i.count || 0, i.amount || 0]),
      ['TOTAL', salesByType.reduce((s, i) => s + (i.count || 0), 0), salesByType.reduce((s, i) => s + (i.amount || 0), 0)],
    ];
    const wsType = XLSX.utils.aoa_to_sheet(typeData);
    XLSX.utils.book_append_sheet(wb, wsType, 'Par Type');
  }

  // Feuille Ventes par Catégorie
  if (salesByCategory.length > 0) {
    const catData = [
      ['VENTES PAR CATÉGORIE'],
      ['Catégorie', 'Articles', 'Montant'],
      ...salesByCategory.map(i => [i.category || 'Sans catégorie', i.count || 0, i.amount || 0]),
      ['TOTAL', salesByCategory.reduce((s, i) => s + (i.count || 0), 0), salesByCategory.reduce((s, i) => s + (i.amount || 0), 0)],
    ];
    const wsCat = XLSX.utils.aoa_to_sheet(catData);
    XLSX.utils.book_append_sheet(wb, wsCat, 'Par Catégorie');
  }

  // Feuille Top Produits
  if (topProducts.length > 0) {
    const topData = [
      ['TOP PRODUITS'],
      ['Rang', 'Produit', 'Quantité', 'Revenus'],
      ...topProducts.map((i, idx) => [idx + 1, i.name || 'Produit', i.quantity || 0, i.revenue || 0]),
    ];
    const wsTop = XLSX.utils.aoa_to_sheet(topData);
    XLSX.utils.book_append_sheet(wb, wsTop, 'Top Produits');
  }

  return await saveExcelFile(wb, fileName);
};

// ============================================
// EXPORT FINANCE
// ============================================

export const exportFinanceReport = async (data, period, format = 'pdf') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Finance_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    const html = generateFinancePDFHtml(data, periodLabel);
    return await generatePDF(html, fileName);
  } else {
    return await generateFinanceExcel(data, periodLabel, fileName);
  }
};

const generateFinancePDFHtml = (data, periodLabel) => {
  const summary = data?.summary || {};
  const paymentsByMethod = data?.paymentsByMethod || [];
  const expensesByCategory = data?.expensesByCategory || [];

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      ${generatePDFStyles()}
    </head>
    <body>
      <div class="header">
        <h1>RAPPORT FINANCIER</h1>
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
      </div>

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

      <!-- Dépenses par Catégorie -->
      ${expensesByCategory.length > 0 ? `
      <div class="section">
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
  const expensesByCategory = data?.expensesByCategory || [];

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
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Résumé');

  // Feuille Paiements
  if (paymentsByMethod.length > 0) {
    const payData = [
      ['PAIEMENTS PAR MÉTHODE'],
      ['Méthode', 'Transactions', 'Montant'],
      ...paymentsByMethod.map(i => [i.method || 'Espèces', i.count || 0, i.amount || 0]),
      ['TOTAL', paymentsByMethod.reduce((s, i) => s + (i.count || 0), 0), paymentsByMethod.reduce((s, i) => s + (i.amount || 0), 0)],
    ];
    const wsPay = XLSX.utils.aoa_to_sheet(payData);
    XLSX.utils.book_append_sheet(wb, wsPay, 'Paiements');
  }

  // Feuille Dépenses
  if (expensesByCategory.length > 0) {
    const expData = [
      ['DÉPENSES PAR CATÉGORIE'],
      ['Catégorie', 'Opérations', 'Montant'],
      ...expensesByCategory.map(i => [i.category || 'Sans catégorie', i.count || 0, i.amount || 0]),
      ['TOTAL', expensesByCategory.reduce((s, i) => s + (i.count || 0), 0), expensesByCategory.reduce((s, i) => s + (i.amount || 0), 0)],
    ];
    const wsExp = XLSX.utils.aoa_to_sheet(expData);
    XLSX.utils.book_append_sheet(wb, wsExp, 'Dépenses');
  }

  return await saveExcelFile(wb, fileName);
};

// ============================================
// EXPORT PERSONNEL
// ============================================

export const exportStaffReport = async (data, period, format = 'pdf') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Personnel_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    const html = generateStaffPDFHtml(data, periodLabel);
    return await generatePDF(html, fileName);
  } else {
    return await generateStaffExcel(data, periodLabel, fileName);
  }
};

const generateStaffPDFHtml = (data, periodLabel) => {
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
        <div class="section-title">CLASSEMENT PERFORMANCE</div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Employé</th>
              <th>Rôle</th>
              <th>Commandes</th>
              <th>CA Généré</th>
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
              </tr>
            `).join('')}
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
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Résumé');

  // Feuille Classement
  if (staff.length > 0) {
    const staffData = [
      ['CLASSEMENT PERFORMANCE'],
      ['Rang', 'Employé', 'Rôle', 'Commandes', 'CA Généré'],
      ...staff.sort((a, b) => (b.total_revenue || 0) - (a.total_revenue || 0))
        .map((m, idx) => [idx + 1, m.full_name || m.username || 'Employé', m.role || 'Staff', m.orders_count || 0, m.total_revenue || 0]),
    ];
    const wsStaff = XLSX.utils.aoa_to_sheet(staffData);
    XLSX.utils.book_append_sheet(wb, wsStaff, 'Classement');
  }

  return await saveExcelFile(wb, fileName);
};

// ============================================
// EXPORT STOCK
// ============================================

export const exportStockReport = async (data, period, format = 'pdf') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Stock_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    const html = generateStockPDFHtml(data, periodLabel);
    return await generatePDF(html, fileName);
  } else {
    return await generateStockExcel(data, periodLabel, fileName);
  }
};

const generateStockPDFHtml = (data, periodLabel) => {
  const summary = data?.summary || {};
  const lowStockItems = data?.lowStockItems || [];
  const movements = data?.movements || [];

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      ${generatePDFStyles()}
    </head>
    <body>
      <div class="header">
        <h1>RAPPORT STOCK & INVENTAIRE</h1>
        <div class="subtitle">État des stocks et mouvements</div>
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
      </div>

      <!-- Alertes Stock Bas -->
      ${lowStockItems.length > 0 ? `
      <div class="section">
        <div class="section-title">⚠️ ALERTES STOCK BAS</div>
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
                <td>${item.current_stock || 0} ${item.unit || ''}</td>
                <td>${item.min_stock || 0} ${item.unit || ''}</td>
                <td><span class="badge ${(item.current_stock || 0) === 0 ? 'badge-danger' : 'badge-warning'}">${(item.current_stock || 0) === 0 ? 'RUPTURE' : 'BAS'}</span></td>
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

const generateStockExcel = async (data, periodLabel, fileName) => {
  const summary = data?.summary || {};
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
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Résumé');

  // Feuille Alertes
  if (lowStockItems.length > 0) {
    const alertData = [
      ['ALERTES STOCK BAS'],
      ['Ingrédient', 'Stock Actuel', 'Seuil Min', 'Unité', 'Statut'],
      ...lowStockItems.map(i => [
        i.name || 'Ingrédient',
        i.current_stock || 0,
        i.min_stock || 0,
        i.unit || '',
        (i.current_stock || 0) === 0 ? 'RUPTURE' : 'BAS'
      ]),
    ];
    const wsAlert = XLSX.utils.aoa_to_sheet(alertData);
    XLSX.utils.book_append_sheet(wb, wsAlert, 'Alertes');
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
      // shareAsync peut ne pas résoudre si l'utilisateur annule sur certains appareils
      // On considère le succès dès que le fichier est généré
      Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Partager ${fileName}`,
        UTI: 'com.adobe.pdf',
      }).catch(() => {}); // Ignorer les erreurs de partage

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
      // shareAsync peut ne pas résoudre si l'utilisateur annule sur certains appareils
      // On considère le succès dès que le fichier est généré
      Sharing.shareAsync(uri, {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: `Partager ${fileName}`,
      }).catch(() => {}); // Ignorer les erreurs de partage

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
