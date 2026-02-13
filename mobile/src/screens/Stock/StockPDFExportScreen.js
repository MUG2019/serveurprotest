/**
 * Ecran d'export PDF des rapports stock
 * Generation et partage de rapports PDF
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const REPORT_TYPES = [
  { id: 'purchase_order', label: "Bon d'achat", icon: 'shoppingCart', endpoint: '/api/stock/purchases' },
  { id: 'output_voucher', label: 'Bon de sortie', icon: 'logOut', endpoint: '/api/stock/outputs' },
  { id: 'inventory_report', label: "Rapport d'inventaire", icon: 'clipboard', endpoint: '/api/stock/inventory-sessions' },
  { id: 'supplier_report', label: 'Fiche fournisseur', icon: 'truck', endpoint: '/api/stock/suppliers' },
  { id: 'food_cost', label: 'Rapport food cost', icon: 'dollarSign', endpoint: '/api/stock/food-cost' },
  { id: 'kpi_report', label: 'Rapport KPIs', icon: 'barChart2', endpoint: '/api/stock/kpis' },
];

const StockPDFExportScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [selectedReport, setSelectedReport] = useState(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [generating, setGenerating] = useState(false);

  const formatDateInput = (text) => {
    const cleaned = text.replace(/[^0-9]/g, '');
    if (cleaned.length <= 2) return cleaned;
    if (cleaned.length <= 4) return `${cleaned.slice(0, 2)}/${cleaned.slice(2)}`;
    return `${cleaned.slice(0, 2)}/${cleaned.slice(2, 4)}/${cleaned.slice(4, 8)}`;
  };

  const parseDate = (dateStr) => {
    const parts = dateStr.split('/');
    if (parts.length !== 3) return null;
    const [day, month, year] = parts;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  };

  const generateHTML = (reportType, data) => {
    const title = REPORT_TYPES.find((r) => r.id === reportType)?.label || 'Rapport';
    const dateRange = startDate && endDate ? `Du ${startDate} au ${endDate}` : 'Toutes periodes';

    let tableRows = '';

    switch (reportType) {
      case 'purchase_order':
        tableRows = (data || [])
          .map(
            (item) => `
          <tr>
            <td>${item.reference || '-'}</td>
            <td>${item.supplier_name || '-'}</td>
            <td>${item.ingredient_name || '-'}</td>
            <td>${item.quantity || 0} ${item.unit || ''}</td>
            <td>${(item.total_cost || 0).toLocaleString()} ${currency}</td>
            <td>${item.date ? new Date(item.date).toLocaleDateString('fr-FR') : '-'}</td>
          </tr>`
          )
          .join('');
        tableRows = `
          <table>
            <thead><tr><th>Reference</th><th>Fournisseur</th><th>Ingredient</th><th>Quantite</th><th>Cout total</th><th>Date</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>`;
        break;

      case 'output_voucher':
        tableRows = (data || [])
          .map(
            (item) => `
          <tr>
            <td>${item.ingredient_name || '-'}</td>
            <td>${item.quantity || 0} ${item.unit || ''}</td>
            <td>${item.reason || '-'}</td>
            <td>${item.date ? new Date(item.date).toLocaleDateString('fr-FR') : '-'}</td>
          </tr>`
          )
          .join('');
        tableRows = `
          <table>
            <thead><tr><th>Ingredient</th><th>Quantite</th><th>Motif</th><th>Date</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>`;
        break;

      case 'inventory_report':
        tableRows = (data || [])
          .map(
            (item) => `
          <tr>
            <td>${item.name || '-'}</td>
            <td>${item.status || '-'}</td>
            <td>${item.adjustments_count || 0}</td>
            <td>${item.created_at ? new Date(item.created_at).toLocaleDateString('fr-FR') : '-'}</td>
          </tr>`
          )
          .join('');
        tableRows = `
          <table>
            <thead><tr><th>Session</th><th>Statut</th><th>Ajustements</th><th>Date</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>`;
        break;

      case 'supplier_report':
        tableRows = (data || [])
          .map(
            (item) => `
          <tr>
            <td>${item.name || '-'}</td>
            <td>${item.contact || '-'}</td>
            <td>${item.phone || '-'}</td>
            <td>${item.email || '-'}</td>
            <td>${item.rating ? item.rating + '/5' : '-'}</td>
          </tr>`
          )
          .join('');
        tableRows = `
          <table>
            <thead><tr><th>Fournisseur</th><th>Contact</th><th>Telephone</th><th>Email</th><th>Note</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>`;
        break;

      case 'food_cost':
      case 'kpi_report':
        if (typeof data === 'object' && !Array.isArray(data)) {
          tableRows = Object.entries(data)
            .map(
              ([key, value]) => `
            <tr>
              <td>${key.replace(/_/g, ' ')}</td>
              <td>${typeof value === 'number' ? value.toLocaleString() : value || '-'}</td>
            </tr>`
            )
            .join('');
          tableRows = `
            <table>
              <thead><tr><th>Indicateur</th><th>Valeur</th></tr></thead>
              <tbody>${tableRows}</tbody>
            </table>`;
        }
        break;
    }

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; color: #333; }
          h1 { color: #2563eb; border-bottom: 2px solid #2563eb; padding-bottom: 10px; }
          .meta { color: #666; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th { background-color: #2563eb; color: white; padding: 10px; text-align: left; font-size: 12px; }
          td { padding: 8px 10px; border-bottom: 1px solid #ddd; font-size: 12px; }
          tr:nth-child(even) { background-color: #f8f9fa; }
          .footer { margin-top: 30px; text-align: center; color: #999; font-size: 11px; }
        </style>
      </head>
      <body>
        <h1>${title}</h1>
        <p class="meta">${dateRange} - Genere le ${new Date().toLocaleDateString('fr-FR')}</p>
        ${tableRows}
        <div class="footer">Rapport genere automatiquement - ServeurPro</div>
      </body>
      </html>
    `;
  };

  const handleGenerate = async () => {
    if (!selectedReport) {
      Toast.show({
        type: 'info',
        text1: 'Info',
        text2: 'Veuillez selectionner un type de rapport',
      });
      return;
    }

    setGenerating(true);
    try {
      const report = REPORT_TYPES.find((r) => r.id === selectedReport);
      let url = report.endpoint;

      const params = [];
      if (startDate) {
        const parsed = parseDate(startDate);
        if (parsed) params.push(`start_date=${parsed}`);
      }
      if (endDate) {
        const parsed = parseDate(endDate);
        if (parsed) params.push(`end_date=${parsed}`);
      }
      if (params.length > 0) url += `?${params.join('&')}`;

      const res = await fetchFromServer(url);
      const responseData = await res.json();

      const data = responseData.success ? responseData.data : responseData;
      const html = generateHTML(selectedReport, data);

      const { uri } = await Print.printToFileAsync({ html });

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: `${report.label} - PDF`,
        });
      }

      Toast.show({
        type: 'success',
        text1: 'PDF genere',
        text2: 'Le rapport a ete cree avec succes',
      });
    } catch (error) {
      console.error('Erreur generation PDF:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible de generer le PDF',
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="fileText" size={22} color={colors.primary} />
          <Text style={styles.title}>Export PDF</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        {/* Type de rapport */}
        <Text style={styles.sectionTitle}>Type de rapport</Text>
        <View style={styles.reportGrid}>
          {REPORT_TYPES.map((report) => (
            <TouchableOpacity
              key={report.id}
              style={[
                styles.reportCard,
                selectedReport === report.id && styles.reportCardSelected,
              ]}
              onPress={() => setSelectedReport(report.id)}
            >
              <Icon
                name={report.icon}
                size={24}
                color={selectedReport === report.id ? colors.primary : colors.textSecondary}
              />
              <Text
                style={[
                  styles.reportLabel,
                  selectedReport === report.id && styles.reportLabelSelected,
                ]}
              >
                {report.label}
              </Text>
              {selectedReport === report.id && (
                <View style={styles.checkMark}>
                  <Icon name="check" size={14} color={colors.surface} />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>

        {/* Periode */}
        <Text style={styles.sectionTitle}>Periode (optionnel)</Text>
        <View style={styles.dateRow}>
          <View style={styles.dateField}>
            <Text style={styles.dateLabel}>Date debut</Text>
            <TextInput
              style={styles.dateInput}
              value={startDate}
              onChangeText={(text) => setStartDate(formatDateInput(text))}
              placeholder="JJ/MM/AAAA"
              placeholderTextColor={colors.textSecondary}
              keyboardType="number-pad"
              maxLength={10}
            />
          </View>
          <View style={styles.dateField}>
            <Text style={styles.dateLabel}>Date fin</Text>
            <TextInput
              style={styles.dateInput}
              value={endDate}
              onChangeText={(text) => setEndDate(formatDateInput(text))}
              placeholder="JJ/MM/AAAA"
              placeholderTextColor={colors.textSecondary}
              keyboardType="number-pad"
              maxLength={10}
            />
          </View>
        </View>

        {/* Bouton generer */}
        <View style={styles.generateSection}>
          {generating ? (
            <View style={styles.generatingContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.generatingText}>Generation du PDF en cours...</Text>
            </View>
          ) : (
            <Button
              title="Generer et partager le PDF"
              onPress={handleGenerate}
              disabled={!selectedReport}
              icon="download"
              style={styles.generateButton}
            />
          )}
        </View>

        {/* Info */}
        <View style={styles.infoCard}>
          <Icon name="info" size={20} color={colors.primary} />
          <Text style={styles.infoText}>
            Le PDF sera genere localement puis vous pourrez le partager par email, WhatsApp ou
            l'enregistrer sur votre appareil.
          </Text>
        </View>
      </ScrollView>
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
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    padding: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.md,
    marginTop: spacing.md,
  },

  // Report grid
  reportGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  reportCard: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  reportCardSelected: {
    borderColor: colors.primary,
    borderWidth: 2,
    backgroundColor: colors.primary + '08',
  },
  reportLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    fontWeight: '600',
  },
  reportLabelSelected: {
    color: colors.primary,
  },
  checkMark: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Date
  dateRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  dateField: {
    flex: 1,
  },
  dateLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  dateInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    ...typography.body2,
    color: colors.textPrimary,
  },

  // Generate
  generateSection: {
    marginTop: spacing.xl,
  },
  generateButton: {
    paddingVertical: spacing.md,
  },
  generatingContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  generatingText: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },

  // Info
  infoCard: {
    flexDirection: 'row',
    backgroundColor: colors.primary + '10',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  infoText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 18,
  },
});

export default StockPDFExportScreen;
