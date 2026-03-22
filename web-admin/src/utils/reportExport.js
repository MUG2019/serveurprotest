/**
 * Report Export Utility - Génération PDF et Excel pour les rapports (Web)
 * Design moderne et professionnel inspiré des balance sheets
 */
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';

// Couleurs du thème
const COLORS = {
  primary: [30, 58, 95],      // #1E3A5F - Bleu foncé
  secondary: [46, 80, 119],   // #2E5077
  accent: [16, 185, 129],     // #10B981
  text: [31, 41, 55],         // #1F2937
  textLight: [107, 114, 128], // #6B7280
  white: [255, 255, 255],
  success: [16, 185, 129],
  warning: [245, 158, 11],
  danger: [239, 68, 68],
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

// Labels de période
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

// ============================================
// EXPORT VENTES
// ============================================

export const exportSalesReport = (data, period, format = 'pdf') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Ventes_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    generateSalesPDF(data, periodLabel, fileName);
  } else {
    generateSalesExcel(data, periodLabel, fileName);
  }
};

const generateSalesPDF = (data, periodLabel, fileName) => {
  const doc = new jsPDF();
  const summary = data?.summary || {};
  const salesByType = data?.salesByType || [];
  const salesByCategory = data?.salesByCategory || [];
  const topProducts = data?.topProducts || [];

  // En-tête
  doc.setFillColor(...COLORS.primary);
  doc.rect(0, 0, 210, 35, 'F');
  doc.setTextColor(...COLORS.white);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('RAPPORT DES VENTES', 14, 18);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Période: ${periodLabel} | Généré le ${formatDateTime(Date.now())}`, 14, 28);

  let yPos = 45;

  // KPIs
  doc.setTextColor(...COLORS.text);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('INDICATEURS CLÉS', 14, yPos);
  yPos += 8;

  const kpis = [
    ['Chiffre d\'Affaires', formatCurrency(summary.totalRevenue)],
    ['Commandes', String(summary.totalOrders || 0)],
    ['Panier Moyen', formatCurrency(summary.averageOrder)],
    ['Tables Servies', String(summary.tablesServed || 0)],
  ];

  doc.autoTable({
    startY: yPos,
    head: [['Indicateur', 'Valeur']],
    body: kpis,
    theme: 'grid',
    headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
    styles: { fontSize: 10 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  yPos = doc.lastAutoTable.finalY + 15;

  // Ventes par Type
  if (salesByType.length > 0) {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('VENTES PAR TYPE', 14, yPos);
    yPos += 5;

    const typeData = salesByType.map(item => [
      item.type || 'Sur place',
      String(item.count || 0),
      formatCurrency(item.amount),
    ]);
    typeData.push(['TOTAL',
      String(salesByType.reduce((s, i) => s + (i.count || 0), 0)),
      formatCurrency(salesByType.reduce((s, i) => s + (i.amount || 0), 0))
    ]);

    doc.autoTable({
      startY: yPos,
      head: [['Type', 'Commandes', 'Montant']],
      body: typeData,
      theme: 'grid',
      headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
      styles: { fontSize: 9 },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
      didParseCell: (data) => {
        if (data.row.index === typeData.length - 1) {
          data.cell.styles.fillColor = COLORS.primary;
          data.cell.styles.textColor = COLORS.white;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    yPos = doc.lastAutoTable.finalY + 15;
  }

  // Top Produits
  if (topProducts.length > 0 && yPos < 220) {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('TOP 10 PRODUITS', 14, yPos);
    yPos += 5;

    const topData = topProducts.slice(0, 10).map((item, index) => [
      index < 3 ? ['1er', '2e', '3e'][index] : `${index + 1}e`,
      item.name || 'Produit',
      String(item.quantity || 0),
      formatCurrency(item.revenue),
    ]);

    doc.autoTable({
      startY: yPos,
      head: [['Rang', 'Produit', 'Quantité', 'Revenus']],
      body: topData,
      theme: 'grid',
      headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
      styles: { fontSize: 9 },
      columnStyles: { 0: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'right' } },
    });
  }

  // Pied de page
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.textLight);
    doc.text(`ServeurPro - ${formatDateTime(Date.now())} - Page ${i}/${pageCount}`, 105, 290, { align: 'center' });
  }

  doc.save(`${fileName}.pdf`);
};

const generateSalesExcel = (data, periodLabel, fileName) => {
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

  // Sauvegarder
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  saveAs(new Blob([wbout], { type: 'application/octet-stream' }), `${fileName}.xlsx`);
};

// ============================================
// EXPORT FINANCE
// ============================================

export const exportFinanceReport = (data, period, format = 'pdf') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Finance_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    generateFinancePDF(data, periodLabel, fileName);
  } else {
    generateFinanceExcel(data, periodLabel, fileName);
  }
};

const generateFinancePDF = (data, periodLabel, fileName) => {
  const doc = new jsPDF();
  const summary = data?.summary || {};
  const paymentsByMethod = data?.paymentsByMethod || [];
  const expensesByCategory = data?.expensesByCategory || [];

  // En-tête
  doc.setFillColor(...COLORS.primary);
  doc.rect(0, 0, 210, 35, 'F');
  doc.setTextColor(...COLORS.white);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('RAPPORT FINANCIER', 14, 18);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Période: ${periodLabel} | Généré le ${formatDateTime(Date.now())}`, 14, 28);

  let yPos = 45;

  // KPIs
  doc.setTextColor(...COLORS.text);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('INDICATEURS CLÉS', 14, yPos);
  yPos += 8;

  const kpis = [
    ['Revenus', formatCurrency(summary.totalRevenue)],
    ['Dépenses', formatCurrency(summary.totalExpenses)],
    ['Bénéfice Net', formatCurrency(summary.netProfit)],
    ['Solde Caisse', formatCurrency(summary.cashBalance)],
    ['Pourboires', formatCurrency(summary.totalTips)],
  ];

  doc.autoTable({
    startY: yPos,
    head: [['Indicateur', 'Valeur']],
    body: kpis,
    theme: 'grid',
    headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
    styles: { fontSize: 10 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  yPos = doc.lastAutoTable.finalY + 15;

  // Paiements par Méthode
  if (paymentsByMethod.length > 0) {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('PAIEMENTS PAR MÉTHODE', 14, yPos);
    yPos += 5;

    const payData = paymentsByMethod.map(item => [
      item.method || 'Espèces',
      String(item.count || 0),
      formatCurrency(item.amount),
    ]);
    payData.push(['TOTAL',
      String(paymentsByMethod.reduce((s, i) => s + (i.count || 0), 0)),
      formatCurrency(paymentsByMethod.reduce((s, i) => s + (i.amount || 0), 0))
    ]);

    doc.autoTable({
      startY: yPos,
      head: [['Méthode', 'Transactions', 'Montant']],
      body: payData,
      theme: 'grid',
      headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
      styles: { fontSize: 9 },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
      didParseCell: (data) => {
        if (data.row.index === payData.length - 1) {
          data.cell.styles.fillColor = COLORS.primary;
          data.cell.styles.textColor = COLORS.white;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    yPos = doc.lastAutoTable.finalY + 15;
  }

  // Dépenses par Catégorie
  if (expensesByCategory.length > 0 && yPos < 220) {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('DÉPENSES PAR CATÉGORIE', 14, yPos);
    yPos += 5;

    const expData = expensesByCategory.map(item => [
      item.category || 'Sans catégorie',
      String(item.count || 0),
      formatCurrency(item.amount),
    ]);
    expData.push(['TOTAL',
      String(expensesByCategory.reduce((s, i) => s + (i.count || 0), 0)),
      formatCurrency(expensesByCategory.reduce((s, i) => s + (i.amount || 0), 0))
    ]);

    doc.autoTable({
      startY: yPos,
      head: [['Catégorie', 'Opérations', 'Montant']],
      body: expData,
      theme: 'grid',
      headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
      styles: { fontSize: 9 },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
      didParseCell: (data) => {
        if (data.row.index === expData.length - 1) {
          data.cell.styles.fillColor = COLORS.primary;
          data.cell.styles.textColor = COLORS.white;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });
  }

  // Pied de page
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.textLight);
    doc.text(`ServeurPro - ${formatDateTime(Date.now())} - Page ${i}/${pageCount}`, 105, 290, { align: 'center' });
  }

  doc.save(`${fileName}.pdf`);
};

const generateFinanceExcel = (data, periodLabel, fileName) => {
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

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  saveAs(new Blob([wbout], { type: 'application/octet-stream' }), `${fileName}.xlsx`);
};

// ============================================
// EXPORT PERSONNEL
// ============================================

export const exportStaffReport = (data, period, format = 'pdf') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Personnel_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    generateStaffPDF(data, periodLabel, fileName);
  } else {
    generateStaffExcel(data, periodLabel, fileName);
  }
};

const generateStaffPDF = (data, periodLabel, fileName) => {
  const doc = new jsPDF();
  const summary = data?.summary || {};
  const staff = data?.staff || [];

  // En-tête
  doc.setFillColor(...COLORS.primary);
  doc.rect(0, 0, 210, 35, 'F');
  doc.setTextColor(...COLORS.white);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('RAPPORT PERFORMANCE PERSONNEL', 14, 18);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Période: ${periodLabel} | Généré le ${formatDateTime(Date.now())}`, 14, 28);

  let yPos = 45;

  // KPIs
  doc.setTextColor(...COLORS.text);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('INDICATEURS CLÉS', 14, yPos);
  yPos += 8;

  const kpis = [
    ['Personnel Total', String(summary.totalStaff || 0)],
    ['Personnel Actif', String(summary.activeStaff || 0)],
    ['Commandes', String(summary.totalOrders || 0)],
    ['CA Généré', formatCurrency(summary.totalRevenue)],
  ];

  doc.autoTable({
    startY: yPos,
    head: [['Indicateur', 'Valeur']],
    body: kpis,
    theme: 'grid',
    headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
    styles: { fontSize: 10 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  yPos = doc.lastAutoTable.finalY + 15;

  // Classement Personnel
  if (staff.length > 0) {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('CLASSEMENT PERFORMANCE', 14, yPos);
    yPos += 5;

    const sortedStaff = [...staff].sort((a, b) => (b.total_revenue || 0) - (a.total_revenue || 0));
    const staffData = sortedStaff.map((member, index) => [
      index < 3 ? ['1er', '2e', '3e'][index] : `${index + 1}e`,
      member.full_name || member.username || 'Employé',
      member.role || 'Staff',
      String(member.orders_count || 0),
      formatCurrency(member.total_revenue),
    ]);

    doc.autoTable({
      startY: yPos,
      head: [['Rang', 'Employé', 'Rôle', 'Commandes', 'CA Généré']],
      body: staffData,
      theme: 'grid',
      headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
      styles: { fontSize: 9 },
      columnStyles: { 0: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'right' } },
    });
  }

  // Pied de page
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.textLight);
    doc.text(`ServeurPro - ${formatDateTime(Date.now())} - Page ${i}/${pageCount}`, 105, 290, { align: 'center' });
  }

  doc.save(`${fileName}.pdf`);
};

const generateStaffExcel = (data, periodLabel, fileName) => {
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
    const sortedStaff = [...staff].sort((a, b) => (b.total_revenue || 0) - (a.total_revenue || 0));
    const staffData = [
      ['CLASSEMENT PERFORMANCE'],
      ['Rang', 'Employé', 'Rôle', 'Commandes', 'CA Généré'],
      ...sortedStaff.map((m, idx) => [idx + 1, m.full_name || m.username || 'Employé', m.role || 'Staff', m.orders_count || 0, m.total_revenue || 0]),
    ];
    const wsStaff = XLSX.utils.aoa_to_sheet(staffData);
    XLSX.utils.book_append_sheet(wb, wsStaff, 'Classement');
  }

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  saveAs(new Blob([wbout], { type: 'application/octet-stream' }), `${fileName}.xlsx`);
};

// ============================================
// EXPORT STOCK
// ============================================

export const exportStockReport = (data, period, format = 'pdf') => {
  const periodLabel = getPeriodLabel(period);
  const now = new Date();
  const fileName = `Rapport_Stock_${now.toISOString().split('T')[0]}`;

  if (format === 'pdf') {
    generateStockPDF(data, periodLabel, fileName);
  } else {
    generateStockExcel(data, periodLabel, fileName);
  }
};

const generateStockPDF = (data, periodLabel, fileName) => {
  const doc = new jsPDF();
  const summary = data?.summary || {};
  const lowStockItems = data?.lowStockItems || [];

  // En-tête
  doc.setFillColor(...COLORS.primary);
  doc.rect(0, 0, 210, 35, 'F');
  doc.setTextColor(...COLORS.white);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('RAPPORT STOCK & INVENTAIRE', 14, 18);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Période: ${periodLabel} | Généré le ${formatDateTime(Date.now())}`, 14, 28);

  let yPos = 45;

  // KPIs
  doc.setTextColor(...COLORS.text);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('INDICATEURS CLÉS', 14, yPos);
  yPos += 8;

  const kpis = [
    ['Ingrédients', String(summary.totalIngredients || 0)],
    ['Stock Bas', String(summary.lowStockCount || 0)],
    ['Ruptures', String(summary.outOfStockCount || 0)],
    ['Valeur Stock', formatCurrency(summary.totalValue)],
  ];

  doc.autoTable({
    startY: yPos,
    head: [['Indicateur', 'Valeur']],
    body: kpis,
    theme: 'grid',
    headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
    styles: { fontSize: 10 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  yPos = doc.lastAutoTable.finalY + 15;

  // Alertes Stock Bas
  if (lowStockItems.length > 0) {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('ALERTES STOCK BAS', 14, yPos);
    yPos += 5;

    const alertData = lowStockItems.map(item => [
      item.name || 'Ingrédient',
      `${item.current_stock || 0} ${item.unit || ''}`,
      `${item.min_stock || 0} ${item.unit || ''}`,
      (item.current_stock || 0) === 0 ? 'RUPTURE' : 'BAS',
    ]);

    doc.autoTable({
      startY: yPos,
      head: [['Ingrédient', 'Stock Actuel', 'Seuil Min', 'Statut']],
      body: alertData,
      theme: 'grid',
      headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontStyle: 'bold' },
      styles: { fontSize: 9 },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' } },
      didParseCell: (data) => {
        if (data.column.index === 3 && data.section === 'body') {
          if (data.cell.raw === 'RUPTURE') {
            data.cell.styles.textColor = COLORS.danger;
            data.cell.styles.fontStyle = 'bold';
          } else {
            data.cell.styles.textColor = COLORS.warning;
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });
  }

  // Pied de page
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.textLight);
    doc.text(`ServeurPro - ${formatDateTime(Date.now())} - Page ${i}/${pageCount}`, 105, 290, { align: 'center' });
  }

  doc.save(`${fileName}.pdf`);
};

const generateStockExcel = (data, periodLabel, fileName) => {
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

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  saveAs(new Blob([wbout], { type: 'application/octet-stream' }), `${fileName}.xlsx`);
};

export default {
  exportSalesReport,
  exportFinanceReport,
  exportStaffReport,
  exportStockReport,
};
