/**
 * Ecran Finance - Rapports financiers complets
 * Export PDF et Excel de tous les états statistiques
 * Moteur financier du restaurant avec toutes les données détaillées
 * Version avec tableaux Excel-like pour toutes les sections
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Share,
  Platform,
  FlatList,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

import { Dimensions } from 'react-native';

import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { Icon, Button, Card, Input } from '../../components/ui';
import DateRangePickerModal from '../../components/DateRangePickerModal';
import { isSmallScreen } from '../../utils/responsive';
import { useCurrency } from '../../context/AppContext';

const screenWidth = Dimensions.get('window').width - 40;

const FinanceScreen = ({ navigation, onLogout, currentUser }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [filter, setFilter] = useState('today');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [customStartDate, setCustomStartDate] = useState(null);
  const [customEndDate, setCustomEndDate] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    loadReport();
    const interval = setInterval(loadReport, 30000); // 30 seconds refresh
    return () => clearInterval(interval);
  }, [filter]);

  const getDateRange = () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let start, end;

    switch (filter) {
      case 'today':
        start = today;
        end = new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1);
        break;
      case 'yesterday':
        start = new Date(today.getTime() - 24 * 60 * 60 * 1000);
        end = new Date(today.getTime() - 1);
        break;
      case 'week':
        start = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
        end = now;
        break;
      case 'month':
        start = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
        end = now;
        break;
      case 'custom':
        if (customStartDate && customEndDate) {
          start = new Date(customStartDate);
          start.setHours(0, 0, 0, 0);
          end = new Date(customEndDate);
          end.setHours(23, 59, 59, 999);
        }
        break;
      default:
        start = today;
        end = now;
    }

    return { start, end };
  };

  const loadReport = async () => {
    setLoading(true);
    try {
      const { start, end } = getDateRange();

      if (!start || !end) {
        setLoading(false);
        return;
      }

      const response = await fetchFromServer(
        `/api/stats/finance/report?start=${start.getTime()}&end=${end.getTime()}`
      );
      const result = await response.json();

      if (result.success) {
        setReportData(result.data);
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('Erreur chargement rapport:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger le rapport',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadReport();
  }, [filter, customStartDate, customEndDate]);

  const handleDateRangeApply = (start, end) => {
    setCustomStartDate(start);
    setCustomEndDate(end);
    setFilter('custom');
    setShowDatePicker(false);
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('fr-FR').format(value || 0) + ' ' + currency;
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const getFilterLabel = () => {
    switch (filter) {
      case 'today': return "Aujourd'hui";
      case 'yesterday': return 'Hier';
      case 'week': return '7 derniers jours';
      case 'month': return '30 derniers jours';
      case 'custom':
        if (customStartDate && customEndDate) {
          const formatD = (d) => d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
          return `${formatD(customStartDate)} - ${formatD(customEndDate)}`;
        }
        return 'Personnalise';
      default: return '';
    }
  };

  // ═══════════════════════════════════════════════════════════════
  // DataTable Component - Excel-like table with grid borders
  // ═══════════════════════════════════════════════════════════════
  const DataTable = ({ title, columns, data, totalRow, emptyMessage = 'Aucune donnee' }) => {
    if (!data || data.length === 0) {
      return null;
    }

    const formatValue = (value, format) => {
      if (format === 'currency') {
        return formatCurrency(value);
      }
      if (format === 'percent') {
        return `${value || 0}%`;
      }
      return value ?? '-';
    };

    return (
      <View style={styles.tableSection}>
        {title && <Text style={styles.tableTitle}>{title}</Text>}
        <ScrollView horizontal showsHorizontalScrollIndicator={true}>
          <View style={styles.table}>
            {/* Header Row */}
            <View style={styles.tableHeaderRow}>
              {columns.map((col, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.tableHeaderCell,
                    {
                      width: col.width || 100,
                    }
                  ]}
                >
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { textAlign: col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left' }
                    ]}
                  >
                    {col.label}
                  </Text>
                </View>
              ))}
            </View>
            {/* Data Rows */}
            {data.map((row, rowIdx) => (
              <View key={rowIdx} style={[styles.tableRow, rowIdx % 2 === 1 && styles.tableRowAlt]}>
                {columns.map((col, colIdx) => {
                  const value = row[col.key];
                  const formatted = formatValue(value, col.format);
                  return (
                    <View
                      key={colIdx}
                      style={[
                        styles.tableCell,
                        {
                          width: col.width || 100,
                          backgroundColor: rowIdx % 2 === 1 ? '#D6DCE5' : '#fff',
                        }
                      ]}
                    >
                      <Text
                        style={[
                          styles.tableCellText,
                          col.format === 'currency' && styles.tableCellAmount,
                          col.positive && styles.tableCellPositive,
                          col.negative && styles.tableCellNegative,
                          { textAlign: col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left' }
                        ]}
                        numberOfLines={1}
                      >
                        {formatted}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))}
            {/* Total Row */}
            {totalRow && (
              <View style={styles.tableTotalRow}>
                {columns.map((col, colIdx) => {
                  const value = totalRow[col.key];
                  const formatted = value !== undefined ? formatValue(value, col.format) : '';
                  return (
                    <View
                      key={colIdx}
                      style={[
                        styles.tableTotalCell,
                        {
                          width: col.width || 100,
                        }
                      ]}
                    >
                      <Text
                        style={[
                          styles.tableTotalText,
                          { textAlign: col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left' }
                        ]}
                      >
                        {formatted}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    );
  };

  const generatePDFContent = () => {
    if (!reportData) return '';

    const periodLabel = getFilterLabel();
    const revenue = reportData.revenue || {};
    const payments = reportData.payments || {};
    const expenses = reportData.expenses || {};
    const cashFlow = reportData.cashFlow || {};
    const stockCash = reportData.stockCash || {};
    const stock = reportData.stock || {};

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Rapport Financier Complet</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; color: #333; font-size: 12px; }
          h1 { color: #2c3e50; border-bottom: 3px solid #3498db; padding-bottom: 10px; font-size: 24px; }
          h2 { color: #34495e; margin-top: 25px; border-bottom: 2px solid #bdc3c7; padding-bottom: 8px; font-size: 18px; page-break-after: avoid; }
          h3 { color: #5d6d7e; margin-top: 15px; font-size: 14px; }
          .header { text-align: center; margin-bottom: 30px; }
          .period { background: #3498db; color: white; padding: 12px; border-radius: 5px; text-align: center; margin-bottom: 25px; font-weight: bold; }
          .summary-grid { display: flex; flex-wrap: wrap; gap: 15px; margin-bottom: 25px; }
          .summary-card { flex: 1; min-width: 150px; background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #3498db; }
          .summary-card.success { border-left-color: #27ae60; background: #e8f5e9; }
          .summary-card.warning { border-left-color: #f39c12; background: #fff8e1; }
          .summary-card.danger { border-left-color: #e74c3c; background: #ffebee; }
          .summary-card.info { border-left-color: #9b59b6; background: #f3e5f5; }
          .summary-card h3 { margin: 0 0 5px 0; font-size: 11px; color: #7f8c8d; text-transform: uppercase; }
          .summary-card p { margin: 0; font-size: 18px; font-weight: bold; color: #2c3e50; }
          table { width: 100%; border-collapse: collapse; margin: 15px 0; page-break-inside: auto; }
          tr { page-break-inside: avoid; }
          th, td { padding: 8px 10px; text-align: left; border: 1px solid #ddd; font-size: 11px; }
          th { background: #34495e; color: white; font-weight: bold; }
          tr:nth-child(even) { background: #f8f9fa; }
          .amount { text-align: right; font-weight: bold; }
          .positive { color: #27ae60; }
          .negative { color: #e74c3c; }
          .total-row { background: #34495e !important; color: white; font-weight: bold; }
          .total-row td { color: white; }
          .footer { margin-top: 40px; padding-top: 20px; border-top: 2px solid #bdc3c7; text-align: center; color: #7f8c8d; font-size: 10px; }
          .section-divider { border: none; height: 2px; background: linear-gradient(to right, #3498db, #9b59b6); margin: 30px 0; }
          .executive-summary { background: #ecf0f1; padding: 20px; border-radius: 10px; margin-bottom: 30px; }
          .two-columns { display: flex; gap: 20px; }
          .two-columns > div { flex: 1; }
          .highlight-box { background: #fff; padding: 15px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin-bottom: 15px; }
          @media print {
            body { padding: 10px; }
            .page-break { page-break-before: always; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>RAPPORT FINANCIER COMPLET</h1>
          <p style="font-size: 14px; color: #7f8c8d;">Restaurant Orders Management System</p>
        </div>

        <div class="period">
          PERIODE: ${periodLabel}
        </div>

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- RÉSUMÉ EXÉCUTIF -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        <div class="executive-summary">
          <h2 style="margin-top: 0; border: none;">RÉSUMÉ EXÉCUTIF</h2>
          <div class="summary-grid">
            <div class="summary-card success">
              <h3>Chiffre d'Affaires</h3>
              <p>${formatCurrency(reportData.summary?.totalRevenue)}</p>
            </div>
            <div class="summary-card">
              <h3>Commandes</h3>
              <p>${reportData.summary?.totalOrders || 0}</p>
            </div>
            <div class="summary-card info">
              <h3>Panier Moyen</h3>
              <p>${formatCurrency(reportData.summary?.averageOrder)}</p>
            </div>
            <div class="summary-card warning">
              <h3>Total Depenses</h3>
              <p>${formatCurrency(reportData.summary?.totalExpenses)}</p>
            </div>
            <div class="summary-card ${(reportData.summary?.netProfit || 0) >= 0 ? 'success' : 'danger'}">
              <h3>Benefice Net</h3>
              <p>${formatCurrency(reportData.summary?.netProfit)}</p>
            </div>
            <div class="summary-card">
              <h3>Tables Servies</h3>
              <p>${reportData.summary?.tablesServed || 0}</p>
            </div>
          </div>
          <div class="two-columns">
            <div class="highlight-box">
              <h3>Caisse Principale</h3>
              <p style="font-size: 20px; color: #27ae60; font-weight: bold;">${formatCurrency(reportData.summary?.cashBalance)}</p>
            </div>
            <div class="highlight-box">
              <h3>Caisse Stock</h3>
              <p style="font-size: 20px; color: #3498db; font-weight: bold;">${formatCurrency(reportData.summary?.stockCashBalance)}</p>
            </div>
          </div>
        </div>

        <hr class="section-divider">

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- DÉTAIL DES VENTES -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        <h2>DÉTAIL DES VENTES</h2>

        <!-- Ventes par Type -->
        <h3>Ventes par Type de Commande</h3>
        <table>
          <thead>
            <tr><th>Type</th><th>Nombre</th><th class="amount">Montant</th></tr>
          </thead>
          <tbody>
            ${(reportData.salesByType || []).map(item => `
              <tr>
                <td>${item.type_label || item.order_type}</td>
                <td>${item.count}</td>
                <td class="amount">${formatCurrency(item.total)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td><strong>TOTAL</strong></td>
              <td><strong>${reportData.summary?.totalOrders || 0}</strong></td>
              <td class="amount"><strong>${formatCurrency(reportData.summary?.totalRevenue)}</strong></td>
            </tr>
          </tbody>
        </table>

        <!-- Ventes par Categorie -->
        ${(revenue.salesByCategory || []).length > 0 ? `
          <h3>Ventes par Categorie de Menu</h3>
          <table>
            <thead>
              <tr><th>Categorie</th><th>Commandes</th><th>Articles</th><th class="amount">Montant</th></tr>
            </thead>
            <tbody>
              ${revenue.salesByCategory.map(item => `
                <tr>
                  <td>${item.category || 'Non categorise'}</td>
                  <td>${item.orders_count}</td>
                  <td>${item.items_sold}</td>
                  <td class="amount">${formatCurrency(item.total)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <!-- Ventes par Serveur -->
        ${(revenue.salesByServer || []).length > 0 ? `
          <h3>Performance par Serveur</h3>
          <table>
            <thead>
              <tr><th>Serveur</th><th>Commandes</th><th class="amount">Chiffre d'Affaires</th></tr>
            </thead>
            <tbody>
              ${revenue.salesByServer.map(item => `
                <tr>
                  <td>${item.server_name}</td>
                  <td>${item.orders_count}</td>
                  <td class="amount">${formatCurrency(item.total)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <!-- Ventes par Table -->
        ${(revenue.salesByTable || []).length > 0 ? `
          <h3>Ventes par Table</h3>
          <table>
            <thead>
              <tr><th>Table</th><th>Commandes</th><th class="amount">Montant</th></tr>
            </thead>
            <tbody>
              ${revenue.salesByTable.map(item => `
                <tr>
                  <td>${item.table_name}</td>
                  <td>${item.orders_count}</td>
                  <td class="amount">${formatCurrency(item.total)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <div class="page-break"></div>

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- LISTE DÉTAILLÉE DES COMMANDES -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        ${(revenue.ordersList || []).length > 0 ? `
          <h2>LISTE DÉTAILLÉE DES COMMANDES (${revenue.ordersList.length} commandes)</h2>
          <table>
            <thead>
              <tr><th>Date</th><th>Table</th><th>Serveur</th><th>Type</th><th>Client</th><th class="amount">Montant</th><th>Statut</th></tr>
            </thead>
            <tbody>
              ${revenue.ordersList.slice(0, 50).map(o => `
                <tr>
                  <td>${o.date_formatted}</td>
                  <td>${o.table_name || '-'}</td>
                  <td>${o.server_name || '-'}</td>
                  <td>${o.type_label}</td>
                  <td>${o.customer_name || '-'}</td>
                  <td class="amount">${formatCurrency(o.total_amount)}</td>
                  <td>${o.status}</td>
                </tr>
              `).join('')}
              ${revenue.ordersList.length > 50 ? `
                <tr><td colspan="7" style="text-align: center; font-style: italic;">... et ${revenue.ordersList.length - 50} autres commandes (voir Excel pour la liste complete)</td></tr>
              ` : ''}
            </tbody>
          </table>
        ` : ''}

        <hr class="section-divider">

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- ENCAISSEMENTS -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        <h2>ENCAISSEMENTS</h2>

        <h3>Paiements par Mode</h3>
        <table>
          <thead>
            <tr><th>Mode de Paiement</th><th>Type</th><th>Transactions</th><th class="amount">Montant</th></tr>
          </thead>
          <tbody>
            ${(payments.byMethod || reportData.paymentsByMethod || []).map(item => `
              <tr>
                <td>${item.payment_method}</td>
                <td>${item.payment_type || '-'}</td>
                <td>${item.count}</td>
                <td class="amount positive">${formatCurrency(item.total)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="2"><strong>TOTAL ENCAISSE</strong></td>
              <td><strong>${(payments.byMethod || reportData.paymentsByMethod || []).reduce((sum, p) => sum + p.count, 0)}</strong></td>
              <td class="amount"><strong>${formatCurrency(reportData.summary?.totalPaymentsReceived)}</strong></td>
            </tr>
          </tbody>
        </table>

        <!-- Liste des paiements -->
        ${(payments.list || []).length > 0 ? `
          <h3>Liste Detaillee des Paiements (${payments.list.length} transactions)</h3>
          <table>
            <thead>
              <tr><th>Date</th><th>Mode</th><th>Table</th><th>Serveur</th><th>Par</th><th class="amount">Montant</th></tr>
            </thead>
            <tbody>
              ${payments.list.slice(0, 30).map(p => `
                <tr>
                  <td>${p.date_formatted}</td>
                  <td>${p.payment_method}</td>
                  <td>${p.table_name || '-'}</td>
                  <td>${p.server_name || '-'}</td>
                  <td>${p.created_by_name || '-'}</td>
                  <td class="amount positive">${formatCurrency(p.amount)}</td>
                </tr>
              `).join('')}
              ${payments.list.length > 30 ? `
                <tr><td colspan="6" style="text-align: center; font-style: italic;">... et ${payments.list.length - 30} autres paiements</td></tr>
              ` : ''}
            </tbody>
          </table>
        ` : ''}

        <!-- Pourboires -->
        ${(payments.tips || []).length > 0 ? `
          <h3>Pourboires (${payments.tips.length} - Total: ${formatCurrency(reportData.summary?.totalTips)})</h3>
          <table>
            <thead>
              <tr><th>Date</th><th>Serveur</th><th>Mode Paiement</th><th class="amount">Montant</th></tr>
            </thead>
            <tbody>
              ${payments.tips.map(t => `
                <tr>
                  <td>${t.date_formatted}</td>
                  <td>${t.server_name || '-'}</td>
                  <td>${t.payment_method || '-'}</td>
                  <td class="amount positive">${formatCurrency(t.amount)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <div class="page-break"></div>

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- DÉPENSES -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        <h2>DÉPENSES</h2>

        <h3>Depenses par Categorie</h3>
        <table>
          <thead>
            <tr><th>Categorie</th><th>Nombre</th><th class="amount">Montant</th></tr>
          </thead>
          <tbody>
            ${(expenses.byCategory || reportData.expensesByCategory || []).map(item => `
              <tr>
                <td>${item.category_icon || ''} ${item.category_name}</td>
                <td>${item.count}</td>
                <td class="amount negative">${formatCurrency(item.total)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td><strong>TOTAL DEPENSES</strong></td>
              <td><strong>${(expenses.byCategory || reportData.expensesByCategory || []).reduce((sum, e) => sum + e.count, 0)}</strong></td>
              <td class="amount"><strong>${formatCurrency(reportData.summary?.totalExpenses)}</strong></td>
            </tr>
          </tbody>
        </table>

        <!-- Liste des depenses -->
        ${(expenses.list || []).length > 0 ? `
          <h3>Liste Detaillee des Depenses (${expenses.list.length} depenses)</h3>
          <table>
            <thead>
              <tr><th>Date</th><th>Categorie</th><th>Description</th><th>Par</th><th class="amount">Montant</th></tr>
            </thead>
            <tbody>
              ${expenses.list.slice(0, 30).map(e => `
                <tr>
                  <td>${e.date_formatted}</td>
                  <td>${e.category_icon || ''} ${e.category_name}</td>
                  <td>${e.description || '-'}</td>
                  <td>${e.created_by_name || '-'}</td>
                  <td class="amount negative">${formatCurrency(e.amount)}</td>
                </tr>
              `).join('')}
              ${expenses.list.length > 30 ? `
                <tr><td colspan="5" style="text-align: center; font-style: italic;">... et ${expenses.list.length - 30} autres depenses</td></tr>
              ` : ''}
            </tbody>
          </table>
        ` : ''}

        <hr class="section-divider">

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- FLUX DE TRÉSORERIE -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        <h2>FLUX DE TRÉSORERIE</h2>

        <div class="summary-grid">
          <div class="summary-card success">
            <h3>Total Entrees</h3>
            <p>${formatCurrency(cashFlow.totalInflows)}</p>
          </div>
          <div class="summary-card danger">
            <h3>Total Sorties</h3>
            <p>${formatCurrency(cashFlow.totalOutflows)}</p>
          </div>
          <div class="summary-card">
            <h3>Solde Actuel</h3>
            <p>${formatCurrency(cashFlow.currentBalance)}</p>
          </div>
        </div>

        <h3>Mouvements de Caisse par Type</h3>
        <table>
          <thead>
            <tr><th>Type</th><th>Nombre</th><th class="amount">Montant</th></tr>
          </thead>
          <tbody>
            ${(cashFlow.summary || reportData.cashMovements || []).map(item => `
              <tr>
                <td>${item.type_label || item.type}</td>
                <td>${item.count}</td>
                <td class="amount ${['deposit', 'sale', 'opening'].includes(item.type) ? 'positive' : 'negative'}">
                  ${formatCurrency(item.total)}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- CAISSE STOCK -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        <h2>CAISSE STOCK</h2>
        <div class="summary-grid">
          <div class="summary-card success">
            <h3>Approvisionnements</h3>
            <p>${formatCurrency(stockCash.totalDeposits)}</p>
          </div>
          <div class="summary-card warning">
            <h3>Depenses Stock</h3>
            <p>${formatCurrency(stockCash.totalExpenses)}</p>
          </div>
          <div class="summary-card">
            <h3>Solde</h3>
            <p>${formatCurrency(stockCash.balance)}</p>
          </div>
        </div>

        ${(stockCash.movements || []).length > 0 ? `
          <h3>Mouvements Caisse Stock</h3>
          <table>
            <thead>
              <tr><th>Date</th><th>Type</th><th>Description</th><th>Par</th><th class="amount">Montant</th><th class="amount">Solde</th></tr>
            </thead>
            <tbody>
              ${stockCash.movements.slice(0, 20).map(m => `
                <tr>
                  <td>${m.date_formatted}</td>
                  <td>${m.type_label}</td>
                  <td>${m.description || '-'}</td>
                  <td>${m.created_by_name || '-'}</td>
                  <td class="amount ${m.type === 'expense' || m.type === 'withdrawal' ? 'negative' : 'positive'}">${formatCurrency(m.amount)}</td>
                  <td class="amount">${formatCurrency(m.balance)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <div class="page-break"></div>

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- ÉTAT DU STOCK -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        <h2>ÉTAT DU STOCK</h2>
        <div class="summary-grid">
          <div class="summary-card">
            <h3>Total Ingredients</h3>
            <p>${stock.stats?.totalIngredients || reportData.stockStats?.totalIngredients || 0}</p>
          </div>
          <div class="summary-card warning">
            <h3>Stock Bas</h3>
            <p>${stock.stats?.lowStockCount || reportData.stockStats?.lowStockCount || 0}</p>
          </div>
          <div class="summary-card danger">
            <h3>Rupture de Stock</h3>
            <p>${stock.stats?.outOfStockCount || reportData.stockStats?.outOfStockCount || 0}</p>
          </div>
          <div class="summary-card success">
            <h3>Valeur du Stock</h3>
            <p>${formatCurrency(stock.stats?.totalValue || reportData.stockStats?.totalValue)}</p>
          </div>
        </div>

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- TOP PRODUITS -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        ${(reportData.topProducts || []).length > 0 ? `
          <h2>TOP 10 PRODUITS VENDUS</h2>
          <table>
            <thead>
              <tr><th>#</th><th>Produit</th><th>Categorie</th><th>Prix Unitaire</th><th>Quantite</th><th class="amount">Chiffre d'Affaires</th></tr>
            </thead>
            <tbody>
              ${reportData.topProducts.map((item, index) => `
                <tr>
                  <td><strong>${index + 1}</strong></td>
                  <td>${item.name}</td>
                  <td>${item.category || '-'}</td>
                  <td>${formatCurrency(item.unit_price)}</td>
                  <td>${item.quantity_sold || item.quantity}</td>
                  <td class="amount">${formatCurrency(item.total_revenue || item.revenue)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <!-- ═══════════════════════════════════════════════════════════════ -->
        <!-- LISTE COMPLÈTE DES PRODUITS VENDUS -->
        <!-- ═══════════════════════════════════════════════════════════════ -->
        ${(revenue.salesByProduct || []).length > 10 ? `
          <h2>TOUS LES PRODUITS VENDUS (${revenue.salesByProduct.length} produits)</h2>
          <table>
            <thead>
              <tr><th>Produit</th><th>Categorie</th><th>Prix Unit.</th><th>Qte</th><th class="amount">CA</th></tr>
            </thead>
            <tbody>
              ${revenue.salesByProduct.map(item => `
                <tr>
                  <td>${item.name}</td>
                  <td>${item.category || '-'}</td>
                  <td>${formatCurrency(item.unit_price)}</td>
                  <td>${item.quantity_sold}</td>
                  <td class="amount">${formatCurrency(item.total_revenue)}</td>
                </tr>
              `).join('')}
              <tr class="total-row">
                <td colspan="3"><strong>TOTAL</strong></td>
                <td><strong>${revenue.salesByProduct.reduce((sum, p) => sum + (p.quantity_sold || 0), 0)}</strong></td>
                <td class="amount"><strong>${formatCurrency(revenue.salesByProduct.reduce((sum, p) => sum + (p.total_revenue || 0), 0))}</strong></td>
              </tr>
            </tbody>
          </table>
        ` : ''}

        <div class="footer">
          <p><strong>Rapport genere le ${new Date().toLocaleString('fr-FR')}</strong></p>
          <p>Restaurant Orders Management System - Rapport Financier Complet</p>
          <p style="margin-top: 10px; font-size: 9px;">Ce document contient des informations confidentielles et est reserve a un usage interne.</p>
        </div>
      </body>
      </html>
    `;
  };

  const exportPDF = async () => {
    if (!reportData) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Aucune donnée à exporter',
      });
      return;
    }

    setExporting(true);
    try {
      const html = generatePDFContent();
      const { uri } = await Print.printToFileAsync({
        html,
        base64: false,
      });

      const fileName = `rapport_financier_${getFilterLabel().replace(/[\/\s]/g, '_')}.pdf`;
      const newUri = FileSystem.documentDirectory + fileName;

      await FileSystem.moveAsync({
        from: uri,
        to: newUri,
      });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(newUri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Exporter le rapport PDF',
        });
      } else {
        Toast.show({
          type: 'success',
          text1: 'PDF genere',
          text2: `Fichier sauvegarde: ${fileName}`,
        });
      }
    } catch (error) {
      console.error('Erreur export PDF:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de generer le PDF',
      });
    } finally {
      setExporting(false);
    }
  };

  const exportExcel = async () => {
    if (!reportData) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Aucune donnée à exporter',
      });
      return;
    }

    setExporting(true);
    try {
      const { start, end } = getDateRange();

      const response = await fetchFromServer(
        `/api/stats/finance/export-excel?start=${start.getTime()}&end=${end.getTime()}`
      );

      if (!response.ok) {
        throw new Error('Erreur serveur');
      }

      const blob = await response.blob();
      const fileName = `rapport_financier_${getFilterLabel().replace(/[\/\s]/g, '_')}.xlsx`;
      const fileUri = FileSystem.documentDirectory + fileName;

      // Convert blob to base64
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64data = reader.result.split(',')[1];
        await FileSystem.writeAsStringAsync(fileUri, base64data, {
          encoding: FileSystem.EncodingType.Base64,
        });

        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            dialogTitle: 'Exporter le rapport Excel',
          });
        }
      };
      reader.readAsDataURL(blob);

    } catch (error) {
      console.error('Erreur export Excel:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de generer le fichier Excel',
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Rapports Financiers</Text>
        <View style={{ width: 60 }} />
      </View>

      {/* Filtres */}
      <View style={styles.filterContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {[
            { key: 'today', label: "Aujourd'hui" },
            { key: 'yesterday', label: 'Hier' },
            { key: 'week', label: '7 jours' },
            { key: 'month', label: '30 jours' },
          ].map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.filterChipText, filter === f.key && styles.filterChipTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[styles.filterChip, filter === 'custom' && styles.filterChipActive]}
            onPress={() => setShowDatePicker(true)}
          >
            <Text style={[styles.filterChipText, filter === 'custom' && styles.filterChipTextActive]}>
              {filter === 'custom' && customStartDate && customEndDate
                ? `${customStartDate.toLocaleDateString('fr-FR')} - ${customEndDate.toLocaleDateString('fr-FR')}`
                : 'Personnalise'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Boutons Export */}
      <View style={styles.exportContainer}>
        <TouchableOpacity
          style={[styles.exportButton, styles.pdfButton]}
          onPress={exportPDF}
          disabled={exporting || !reportData}
        >
          {exporting ? (
            <Icon name="loader" size={20} color="#fff" />
          ) : (
            <>
              <Icon name="fileText" size={20} color="#fff" />
              <Text style={styles.exportText}>Export PDF</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.exportButton, styles.excelButton]}
          onPress={exportExcel}
          disabled={exporting || !reportData}
        >
          {exporting ? (
            <Icon name="loader" size={20} color="#fff" />
          ) : (
            <>
              <Icon name="fileSpreadsheet" size={20} color="#fff" />
              <Text style={styles.exportText}>Export Excel</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {loading && !reportData ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Chargement du rapport...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {reportData && (
            <>
              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 1. RÉSUMÉ EXÉCUTIF - KPI Cards */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Resume Executif</Text>
                <View style={styles.summaryGrid}>
                  <View style={[styles.summaryCard, styles.successCard]}>
                    <Text style={styles.summaryLabel}>Chiffre d'Affaires</Text>
                    <Text style={styles.summaryValue}>{formatCurrency(reportData.summary?.totalRevenue)}</Text>
                  </View>
                  <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Commandes</Text>
                    <Text style={styles.summaryValue}>{reportData.summary?.totalOrders || 0}</Text>
                  </View>
                  <View style={[styles.summaryCard, styles.infoCard]}>
                    <Text style={styles.summaryLabel}>Panier Moyen</Text>
                    <Text style={styles.summaryValue}>{formatCurrency(reportData.summary?.averageOrder)}</Text>
                  </View>
                  <View style={[styles.summaryCard, styles.warningCard]}>
                    <Text style={styles.summaryLabel}>Depenses</Text>
                    <Text style={styles.summaryValue}>{formatCurrency(reportData.summary?.totalExpenses)}</Text>
                  </View>
                  <View style={[
                    styles.summaryCard,
                    (reportData.summary?.netProfit || 0) >= 0 ? styles.successCard : styles.dangerCard
                  ]}>
                    <Text style={styles.summaryLabel}>Benefice Net</Text>
                    <Text style={styles.summaryValue}>{formatCurrency(reportData.summary?.netProfit)}</Text>
                  </View>
                  <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Tables Servies</Text>
                    <Text style={styles.summaryValue}>{reportData.summary?.tablesServed || 0}</Text>
                  </View>
                </View>

                {/* Soldes des caisses */}
                <View style={styles.cashRow}>
                  <View style={[styles.cashItem, styles.cashItemSuccess]}>
                    <Text style={styles.cashLabel}>Caisse Principale</Text>
                    <Text style={[styles.cashValue, { color: colors.success }]}>{formatCurrency(reportData.summary?.cashBalance)}</Text>
                  </View>
                  <View style={[styles.cashItem, styles.cashItemInfo]}>
                    <Text style={styles.cashLabel}>Caisse Stock</Text>
                    <Text style={[styles.cashValue, { color: colors.primary }]}>{formatCurrency(reportData.summary?.stockCashBalance)}</Text>
                  </View>
                </View>
              </View>

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 2. COMPARAISON PÉRIODE PRÉCÉDENTE - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.analytics?.comparison && (
                <DataTable
                  title={`Comparaison Periode Precedente (vs ${reportData.analytics.comparison.previousPeriod?.startFormatted || ''} - ${reportData.analytics.comparison.previousPeriod?.endFormatted || ''})`}
                  columns={[
                    { key: 'indicator', label: 'Indicateur', width: 120 },
                    { key: 'current', label: 'Actuel', width: 120, align: 'right' },
                    { key: 'previous', label: 'Precedent', width: 120, align: 'right' },
                    { key: 'variation', label: 'Variation', width: 100, align: 'right' },
                  ]}
                  data={[
                    {
                      indicator: "Chiffre d'Affaires",
                      current: formatCurrency(reportData.analytics.comparison.revenue?.current),
                      previous: formatCurrency(reportData.analytics.comparison.revenue?.previous),
                      variation: `${parseFloat(reportData.analytics.comparison.revenue?.variation) >= 0 ? '+' : ''}${reportData.analytics.comparison.revenue?.variation}%`,
                    },
                    {
                      indicator: 'Commandes',
                      current: reportData.analytics.comparison.orders?.current?.toString() || '0',
                      previous: reportData.analytics.comparison.orders?.previous?.toString() || '0',
                      variation: `${parseFloat(reportData.analytics.comparison.orders?.variation) >= 0 ? '+' : ''}${reportData.analytics.comparison.orders?.variation}%`,
                    },
                    {
                      indicator: 'Depenses',
                      current: formatCurrency(reportData.analytics.comparison.expenses?.current),
                      previous: formatCurrency(reportData.analytics.comparison.expenses?.previous),
                      variation: `${parseFloat(reportData.analytics.comparison.expenses?.variation) >= 0 ? '+' : ''}${reportData.analytics.comparison.expenses?.variation}%`,
                    },
                  ]}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 3. COMMANDES ANNULÉES - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.analytics?.cancelled && (
                <DataTable
                  title="Commandes Annulees"
                  columns={[
                    { key: 'annulations', label: 'Annulations', width: 120, align: 'center' },
                    { key: 'taux', label: 'Taux', width: 100, align: 'center' },
                    { key: 'montant', label: 'Montant Perdu', width: 140, align: 'right' },
                  ]}
                  data={[{
                    annulations: reportData.analytics.cancelled.count,
                    taux: `${reportData.analytics.cancelled.rate}%`,
                    montant: formatCurrency(reportData.analytics.cancelled.totalLost),
                  }]}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 4. VENTES PAR TYPE - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.salesByType && reportData.salesByType.length > 0 && (
                <DataTable
                  title="Ventes par Type"
                  columns={[
                    { key: 'type', label: 'Type', width: 150 },
                    { key: 'nombre', label: 'Nombre', width: 80, align: 'center' },
                    { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency' },
                  ]}
                  data={reportData.salesByType.map(item => ({
                    type: item.type_label || item.order_type,
                    nombre: item.count,
                    montant: item.total,
                  }))}
                  totalRow={{
                    type: 'TOTAL',
                    nombre: reportData.summary?.totalOrders || 0,
                    montant: reportData.summary?.totalRevenue,
                  }}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 5. VENTES PAR CATÉGORIE - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.revenue?.salesByCategory && reportData.revenue.salesByCategory.length > 0 && (
                <DataTable
                  title="Ventes par Categorie"
                  columns={[
                    { key: 'category', label: 'Categorie', width: 140 },
                    { key: 'orders', label: 'Commandes', width: 90, align: 'center' },
                    { key: 'items', label: 'Articles', width: 80, align: 'center' },
                    { key: 'montant', label: 'Montant', width: 130, align: 'right', format: 'currency' },
                  ]}
                  data={reportData.revenue.salesByCategory.map(item => ({
                    category: item.category || 'Non categorise',
                    orders: item.orders_count,
                    items: item.items_sold,
                    montant: item.total,
                  }))}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 6. VENTES PAR PRODUIT - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.revenue?.salesByProduct && reportData.revenue.salesByProduct.length > 0 && (
                <DataTable
                  title={`Ventes par Produit (${reportData.revenue.salesByProduct.length} produits)`}
                  columns={[
                    { key: 'name', label: 'Produit', width: 150 },
                    { key: 'category', label: 'Categorie', width: 100 },
                    { key: 'unit_price', label: 'Prix Unit.', width: 100, align: 'right', format: 'currency' },
                    { key: 'qty', label: 'Qte', width: 60, align: 'center' },
                    { key: 'ca', label: 'CA', width: 120, align: 'right', format: 'currency' },
                  ]}
                  data={reportData.revenue.salesByProduct.map(item => ({
                    name: item.name,
                    category: item.category || '-',
                    unit_price: item.unit_price,
                    qty: item.quantity_sold,
                    ca: item.total_revenue,
                  }))}
                  totalRow={{
                    name: 'TOTAL',
                    category: '',
                    unit_price: null,
                    qty: reportData.revenue.salesByProduct.reduce((sum, p) => sum + (p.quantity_sold || 0), 0),
                    ca: reportData.revenue.salesByProduct.reduce((sum, p) => sum + (p.total_revenue || 0), 0),
                  }}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 7. TOP 10 PRODUITS - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.topProducts && reportData.topProducts.length > 0 && (
                <DataTable
                  title="Top 10 Produits"
                  columns={[
                    { key: 'rank', label: '#', width: 40, align: 'center' },
                    { key: 'name', label: 'Produit', width: 140 },
                    { key: 'category', label: 'Categorie', width: 100 },
                    { key: 'unit_price', label: 'Prix Unit.', width: 100, align: 'right', format: 'currency' },
                    { key: 'qty', label: 'Qte', width: 60, align: 'center' },
                    { key: 'ca', label: 'CA', width: 120, align: 'right', format: 'currency' },
                  ]}
                  data={reportData.topProducts.map((item, index) => ({
                    rank: index + 1,
                    name: item.name,
                    category: item.category || '-',
                    unit_price: item.unit_price,
                    qty: item.quantity_sold || item.quantity,
                    ca: item.total_revenue || item.revenue,
                  }))}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 8. VENTES PAR SERVEUR - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.revenue?.salesByServer && reportData.revenue.salesByServer.length > 0 && (
                <DataTable
                  title="Ventes par Serveur"
                  columns={[
                    { key: 'server', label: 'Serveur', width: 150 },
                    { key: 'orders', label: 'Commandes', width: 100, align: 'center' },
                    { key: 'ca', label: 'CA', width: 140, align: 'right', format: 'currency' },
                  ]}
                  data={reportData.revenue.salesByServer.map(item => ({
                    server: item.server_name,
                    orders: item.orders_count,
                    ca: item.total,
                  }))}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 9. VENTES PAR TABLE - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.revenue?.salesByTable && reportData.revenue.salesByTable.length > 0 && (
                <DataTable
                  title="Ventes par Table"
                  columns={[
                    { key: 'table', label: 'Table', width: 120 },
                    { key: 'orders', label: 'Commandes', width: 100, align: 'center' },
                    { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency' },
                  ]}
                  data={reportData.revenue.salesByTable.map(item => ({
                    table: item.table_name,
                    orders: item.orders_count,
                    montant: item.total,
                  }))}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 10. VENTES PAR HEURE - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.analytics?.salesByHour && reportData.analytics.salesByHour.length > 0 && (
                <DataTable
                  title={`Ventes par Heure${reportData.analytics.peakHour ? ` (Pic: ${reportData.analytics.peakHour.hour_label})` : ''}`}
                  columns={[
                    { key: 'heure', label: 'Heure', width: 100 },
                    { key: 'commandes', label: 'Commandes', width: 100, align: 'center' },
                    { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency' },
                  ]}
                  data={reportData.analytics.salesByHour.map(item => ({
                    heure: item.hour_label,
                    commandes: item.orders_count,
                    montant: item.total,
                  }))}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 11. VENTES PAR JOUR - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.analytics?.salesByDayOfWeek && reportData.analytics.salesByDayOfWeek.length > 0 && (
                <DataTable
                  title={`Ventes par Jour${reportData.analytics.bestDay ? ` (Meilleur: ${reportData.analytics.bestDay.day_name})` : ''}`}
                  columns={[
                    { key: 'jour', label: 'Jour', width: 120 },
                    { key: 'commandes', label: 'Commandes', width: 100, align: 'center' },
                    { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency' },
                  ]}
                  data={reportData.analytics.salesByDayOfWeek.map(item => ({
                    jour: item.day_name,
                    commandes: item.orders_count,
                    montant: item.total,
                  }))}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 12. PAIEMENTS PAR MODE - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {(reportData.paymentsByMethod || reportData.payments?.byMethod) && (reportData.paymentsByMethod || reportData.payments?.byMethod).length > 0 && (
                <DataTable
                  title="Paiements par Mode"
                  columns={[
                    { key: 'mode', label: 'Mode', width: 120 },
                    { key: 'type', label: 'Type', width: 80 },
                    { key: 'transactions', label: 'Trans.', width: 80, align: 'center' },
                    { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency', positive: true },
                  ]}
                  data={(reportData.paymentsByMethod || reportData.payments?.byMethod).map(item => ({
                    mode: item.payment_method,
                    type: item.payment_type || '-',
                    transactions: item.count,
                    montant: item.total,
                  }))}
                  totalRow={{
                    mode: 'TOTAL',
                    type: '',
                    transactions: (reportData.paymentsByMethod || reportData.payments?.byMethod).reduce((sum, p) => sum + p.count, 0),
                    montant: reportData.summary?.totalPaymentsReceived,
                  }}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 13. LISTE DES PAIEMENTS - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.payments?.list && reportData.payments.list.length > 0 && (
                <DataTable
                  title={`Liste des Paiements (${reportData.payments.list.length} transactions)`}
                  columns={[
                    { key: 'date', label: 'Date', width: 100 },
                    { key: 'mode', label: 'Mode', width: 100 },
                    { key: 'table', label: 'Table', width: 80 },
                    { key: 'serveur', label: 'Serveur', width: 100 },
                    { key: 'par', label: 'Par', width: 100 },
                    { key: 'montant', label: 'Montant', width: 120, align: 'right', format: 'currency', positive: true },
                  ]}
                  data={reportData.payments.list.slice(0, 50).map(item => ({
                    date: item.date_formatted,
                    mode: item.payment_method,
                    table: item.table_name || '-',
                    serveur: item.server_name || '-',
                    par: item.created_by_name || '-',
                    montant: item.amount,
                  }))}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 14. POURBOIRES - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.payments?.tips && reportData.payments.tips.length > 0 && (
                <DataTable
                  title={`Pourboires (${reportData.payments.tips.length} - Total: ${formatCurrency(reportData.summary?.totalTips)})`}
                  columns={[
                    { key: 'date', label: 'Date', width: 100 },
                    { key: 'serveur', label: 'Serveur', width: 140 },
                    { key: 'mode', label: 'Mode', width: 100 },
                    { key: 'montant', label: 'Montant', width: 120, align: 'right', format: 'currency', positive: true },
                  ]}
                  data={reportData.payments.tips.map(item => ({
                    date: item.date_formatted,
                    serveur: item.server_name || 'Non attribue',
                    mode: item.payment_method || '-',
                    montant: item.amount,
                  }))}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 15. DÉPENSES PAR CATÉGORIE - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {(reportData.expensesByCategory || reportData.expenses?.byCategory) && (reportData.expensesByCategory || reportData.expenses?.byCategory).length > 0 && (
                <DataTable
                  title="Depenses par Categorie"
                  columns={[
                    { key: 'category', label: 'Categorie', width: 180 },
                    { key: 'nombre', label: 'Nombre', width: 80, align: 'center' },
                    { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency', negative: true },
                  ]}
                  data={(reportData.expensesByCategory || reportData.expenses?.byCategory).map(item => ({
                    category: `${item.category_icon || ''} ${item.category_name}`,
                    nombre: item.count,
                    montant: item.total,
                  }))}
                  totalRow={{
                    category: 'TOTAL',
                    nombre: (reportData.expensesByCategory || reportData.expenses?.byCategory).reduce((sum, e) => sum + e.count, 0),
                    montant: reportData.summary?.totalExpenses,
                  }}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 16. LISTE DES DÉPENSES - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.expenses?.list && reportData.expenses.list.length > 0 && (
                <DataTable
                  title={`Liste des Depenses (${reportData.expenses.list.length} depenses)`}
                  columns={[
                    { key: 'date', label: 'Date', width: 100 },
                    { key: 'category', label: 'Categorie', width: 120 },
                    { key: 'description', label: 'Description', width: 150 },
                    { key: 'par', label: 'Par', width: 100 },
                    { key: 'montant', label: 'Montant', width: 120, align: 'right', format: 'currency', negative: true },
                  ]}
                  data={reportData.expenses.list.slice(0, 50).map(item => ({
                    date: item.date_formatted,
                    category: `${item.category_icon || ''} ${item.category_name}`,
                    description: item.description || '-',
                    par: item.created_by_name || '-',
                    montant: item.amount,
                  }))}
                />
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 17. FLUX DE TRÉSORERIE - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.cashMovements && reportData.cashMovements.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Flux de Tresorerie</Text>
                  <View style={styles.cashFlowSummary}>
                    <View style={styles.cashFlowItem}>
                      <Text style={styles.cashFlowLabel}>Entrees</Text>
                      <Text style={[styles.cashFlowValue, { color: colors.success }]}>
                        +{formatCurrency(reportData.cashFlow?.totalInflows)}
                      </Text>
                    </View>
                    <View style={styles.cashFlowItem}>
                      <Text style={styles.cashFlowLabel}>Sorties</Text>
                      <Text style={[styles.cashFlowValue, { color: colors.error }]}>
                        -{formatCurrency(reportData.cashFlow?.totalOutflows)}
                      </Text>
                    </View>
                  </View>
                  <DataTable
                    columns={[
                      { key: 'type', label: 'Type', width: 150 },
                      { key: 'nombre', label: 'Nombre', width: 80, align: 'center' },
                      { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency' },
                    ]}
                    data={reportData.cashMovements.map(item => ({
                      type: item.type_label || item.type,
                      nombre: item.count,
                      montant: item.total,
                    }))}
                  />
                </View>
              )}

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 18. CAISSE STOCK - Summary cards + movements table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Caisse Stock</Text>
                <View style={styles.stockCashGrid}>
                  <View style={[styles.stockCashItem, { backgroundColor: '#E8F5E9' }]}>
                    <Text style={styles.stockCashLabel}>Approv.</Text>
                    <Text style={[styles.stockCashValue, { color: colors.success }]}>
                      {formatCurrency(reportData.stockCash?.totalDeposits)}
                    </Text>
                  </View>
                  <View style={[styles.stockCashItem, { backgroundColor: '#FFF3E0' }]}>
                    <Text style={styles.stockCashLabel}>Depenses</Text>
                    <Text style={[styles.stockCashValue, { color: colors.warning }]}>
                      {formatCurrency(reportData.stockCash?.totalExpenses)}
                    </Text>
                  </View>
                  <View style={[styles.stockCashItem, { backgroundColor: '#E3F2FD' }]}>
                    <Text style={styles.stockCashLabel}>Solde</Text>
                    <Text style={[styles.stockCashValue, { color: colors.primary }]}>
                      {formatCurrency(reportData.stockCash?.balance)}
                    </Text>
                  </View>
                </View>
                {reportData.stockCash?.movements && reportData.stockCash.movements.length > 0 && (
                  <DataTable
                    columns={[
                      { key: 'date', label: 'Date', width: 100 },
                      { key: 'type', label: 'Type', width: 100 },
                      { key: 'description', label: 'Description', width: 140 },
                      { key: 'par', label: 'Par', width: 100 },
                      { key: 'montant', label: 'Montant', width: 110, align: 'right', format: 'currency' },
                      { key: 'solde', label: 'Solde', width: 110, align: 'right', format: 'currency' },
                    ]}
                    data={reportData.stockCash.movements.slice(0, 20).map(item => ({
                      date: item.date_formatted,
                      type: item.type_label,
                      description: item.description || '-',
                      par: item.created_by_name || '-',
                      montant: item.amount,
                      solde: item.balance,
                    }))}
                  />
                )}
              </View>

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 19. ÉTAT DU STOCK - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              <DataTable
                title="Etat du Stock"
                columns={[
                  { key: 'indicator', label: 'Indicateur', width: 180 },
                  { key: 'value', label: 'Valeur', width: 150, align: 'right' },
                ]}
                data={[
                  { indicator: 'Total Ingredients', value: (reportData.stockStats?.totalIngredients || 0).toString() },
                  { indicator: 'Stock Bas', value: (reportData.stockStats?.lowStockCount || 0).toString() },
                  { indicator: 'Rupture de Stock', value: (reportData.stockStats?.outOfStockCount || 0).toString() },
                  { indicator: 'Valeur du Stock', value: formatCurrency(reportData.stockStats?.totalValue) },
                ]}
              />

              {/* ═══════════════════════════════════════════════════════════════ */}
              {/* 20. LISTE DES COMMANDES - Table */}
              {/* ═══════════════════════════════════════════════════════════════ */}
              {reportData.revenue?.ordersList && reportData.revenue.ordersList.length > 0 && (
                <DataTable
                  title={`Liste des Commandes (${reportData.revenue.ordersList.length} commandes)`}
                  columns={[
                    { key: 'date', label: 'Date', width: 100 },
                    { key: 'table', label: 'Table', width: 80 },
                    { key: 'serveur', label: 'Serveur', width: 100 },
                    { key: 'type', label: 'Type', width: 80 },
                    { key: 'client', label: 'Client', width: 100 },
                    { key: 'montant', label: 'Montant', width: 110, align: 'right', format: 'currency', positive: true },
                    { key: 'statut', label: 'Statut', width: 80 },
                  ]}
                  data={reportData.revenue.ordersList.slice(0, 50).map(item => ({
                    date: item.date_formatted,
                    table: item.table_name || '-',
                    serveur: item.server_name || '-',
                    type: item.type_label,
                    client: item.customer_name || '-',
                    montant: item.total_amount,
                    statut: item.status,
                  }))}
                />
              )}

              {/* Espace en bas */}
              <View style={{ height: 30 }} />
            </>
          )}
        </ScrollView>
      )}

      {/* Modal Date personnalisee */}
      <DateRangePickerModal
        visible={showDatePicker}
        onClose={() => setShowDatePicker(false)}
        onApply={handleDateRangeApply}
        initialStartDate={customStartDate || new Date()}
        initialEndDate={customEndDate || new Date()}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.primary,
  },
  backButton: {
    padding: spacing.sm,
  },
  headerTitle: {
    ...typography.h3,
    color: '#fff',
  },
  filterContainer: {
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: borderRadius.full,
    marginRight: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  filterChipTextActive: {
    color: '#fff',
  },
  exportContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.md,
  },
  exportButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
  },
  pdfButton: {
    backgroundColor: '#e74c3c',
  },
  excelButton: {
    backgroundColor: '#27ae60',
  },
  exportText: {
    ...typography.body,
    color: '#fff',
    fontWeight: 'bold',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  content: {
    flex: 1,
    padding: spacing.md,
  },
  section: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...shadows.md,
  },
  sectionTitle: {
    ...typography.h4,
    color: colors.text,
    marginBottom: spacing.md,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  summaryCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  successCard: {
    borderLeftColor: colors.success,
  },
  warningCard: {
    borderLeftColor: colors.warning,
  },
  dangerCard: {
    borderLeftColor: colors.error,
  },
  infoCard: {
    borderLeftColor: '#9b59b6',
  },
  summaryLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  summaryValue: {
    ...typography.h4,
    color: colors.text,
  },
  cashRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cashItem: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  cashItemSuccess: {
    borderLeftWidth: 3,
    borderLeftColor: colors.success,
  },
  cashItemInfo: {
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  cashLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  cashValue: {
    ...typography.h4,
    color: colors.primary,
  },
  cashFlowSummary: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  cashFlowItem: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  cashFlowLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  cashFlowValue: {
    ...typography.h4,
    fontWeight: 'bold',
    marginTop: 4,
  },
  stockCashGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  stockCashItem: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  stockCashLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  stockCashValue: {
    ...typography.body,
    fontWeight: 'bold',
  },

  // ═══════════════════════════════════════════════════════════════
  // DataTable Styles - Excel-like grid
  // ═══════════════════════════════════════════════════════════════
  tableSection: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  tableTitle: {
    ...typography.h4,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  table: {
    borderWidth: 1,
    borderColor: '#8e8e8e',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#4472C4', // Excel blue header
  },
  tableHeaderCell: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#8e8e8e',
  },
  tableHeaderText: {
    fontSize: 12,
    color: '#fff',
    fontWeight: 'bold',
  },
  tableRow: {
    flexDirection: 'row',
    backgroundColor: '#fff',
  },
  tableRowAlt: {
    backgroundColor: '#D6DCE5', // Excel alternating row color
  },
  tableCell: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#8e8e8e',
  },
  tableCellText: {
    fontSize: 12,
    color: '#000',
  },
  tableCellAmount: {
    fontWeight: 'bold',
  },
  tableCellPositive: {
    color: '#107C10', // Excel green
  },
  tableCellNegative: {
    color: '#C42B1C', // Excel red
  },
  tableTotalRow: {
    flexDirection: 'row',
    backgroundColor: '#4472C4', // Same as header
  },
  tableTotalCell: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#8e8e8e',
  },
  tableTotalText: {
    fontSize: 12,
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default FinanceScreen;
