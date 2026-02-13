/**
 * Utilitaires d'export de donnees
 * Export CSV et partage
 */

import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Alert, Platform } from 'react-native';

/**
 * Convertit un tableau d'objets en CSV
 * @param {Array} data - Donnees a convertir
 * @param {Array} columns - Colonnes a inclure [{key, label}]
 * @returns {string} - Contenu CSV
 */
export const arrayToCSV = (data, columns) => {
  if (!data || data.length === 0) return '';

  // Header row
  const header = columns.map(col => `"${col.label}"`).join(';');

  // Data rows
  const rows = data.map(item => {
    return columns.map(col => {
      let value = item[col.key];
      if (value === null || value === undefined) value = '';
      if (typeof value === 'number') return value;
      // Escape quotes and wrap in quotes
      return `"${String(value).replace(/"/g, '""')}"`;
    }).join(';');
  });

  return [header, ...rows].join('\n');
};

/**
 * Exporte des donnees en CSV et ouvre le partage
 * @param {Array} data - Donnees a exporter
 * @param {Array} columns - Colonnes [{key, label}]
 * @param {string} filename - Nom du fichier (sans extension)
 */
export const exportToCSV = async (data, columns, filename = 'export') => {
  try {
    if (!data || data.length === 0) {
      Alert.alert('Export', 'Aucune donnee a exporter');
      return false;
    }

    if (!columns || columns.length === 0) {
      Alert.alert('Export', 'Configuration des colonnes manquante');
      return false;
    }

    const csv = arrayToCSV(data, columns);
    if (!csv) {
      Alert.alert('Export', 'Erreur lors de la generation du CSV');
      return false;
    }

    const date = new Date().toISOString().split('T')[0];
    const fullFilename = `${filename}_${date}.csv`;

    // Utiliser cacheDirectory comme fallback si documentDirectory n'est pas disponible
    const baseDir = FileSystem.documentDirectory || FileSystem.cacheDirectory;
    if (!baseDir) {
      Alert.alert('Erreur', 'Repertoire de stockage non disponible');
      return false;
    }

    const fileUri = `${baseDir}${fullFilename}`;

    // Write file
    await FileSystem.writeAsStringAsync(fileUri, csv, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    // Vérifier que le fichier a été créé
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    if (!fileInfo.exists) {
      Alert.alert('Erreur', 'Le fichier n\'a pas pu etre cree');
      return false;
    }

    // Check if sharing is available
    const isAvailable = await Sharing.isAvailableAsync();
    if (isAvailable) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'text/csv',
        dialogTitle: `Exporter ${filename}`,
        UTI: 'public.comma-separated-values-text',
      });
      return true;
    } else {
      Alert.alert('Export reussi', `Fichier sauvegarde:\n${fullFilename}\n\n${data.length} ligne(s) exportee(s)`);
      return true;
    }
  } catch (error) {
    console.error('Erreur export CSV:', error);
    const errorMessage = error?.message || 'Erreur inconnue';
    Alert.alert('Erreur d\'export', `Impossible d'exporter les donnees.\n\nDetails: ${errorMessage}`);
    return false;
  }
};

/**
 * Colonnes predefinies pour les exports courants
 */
export const EXPORT_COLUMNS = {
  ingredients: [
    { key: 'name', label: 'Nom' },
    { key: 'category', label: 'Categorie' },
    { key: 'current_stock', label: 'Stock actuel' },
    { key: 'unit', label: 'Unite' },
    { key: 'min_stock_level', label: 'Seuil min' },
    { key: 'unit_price', label: 'Prix unitaire' },
  ],
  purchases: [
    { key: 'reference', label: 'Reference' },
    { key: 'supplier', label: 'Fournisseur' },
    { key: 'created_at', label: 'Date' },
    { key: 'total_amount', label: 'Montant' },
    { key: 'status', label: 'Statut' },
  ],
  outputs: [
    { key: 'reference', label: 'Reference' },
    { key: 'destination', label: 'Destination' },
    { key: 'created_at', label: 'Date' },
    { key: 'total_quantity', label: 'Quantite totale' },
    { key: 'status', label: 'Statut' },
  ],
  waste: [
    { key: 'ingredient_name', label: 'Ingredient' },
    { key: 'waste_reason_name', label: 'Raison' },
    { key: 'quantity', label: 'Quantite' },
    { key: 'created_at', label: 'Date' },
    { key: 'status', label: 'Statut' },
  ],
  suppliers: [
    { key: 'name', label: 'Nom' },
    { key: 'contact_name', label: 'Contact' },
    { key: 'phone', label: 'Telephone' },
    { key: 'email', label: 'Email' },
    { key: 'overall_score', label: 'Score' },
  ],
  movements: [
    { key: 'ingredient_name', label: 'Ingredient' },
    { key: 'type', label: 'Type' },
    { key: 'quantity', label: 'Quantite' },
    { key: 'unit', label: 'Unite' },
    { key: 'created_at', label: 'Date' },
  ],
  analytics_abc: [
    { key: 'name', label: 'Ingredient' },
    { key: 'classification', label: 'Classe ABC' },
    { key: 'value', label: 'Valeur' },
    { key: 'percentage', label: 'Pourcentage' },
  ],
  analytics_consumption: [
    { key: 'ingredient_name', label: 'Ingredient' },
    { key: 'total_consumed', label: 'Consommation totale' },
    { key: 'avg_daily', label: 'Moyenne jour' },
    { key: 'unit', label: 'Unite' },
  ],
};

export default {
  arrayToCSV,
  exportToCSV,
  EXPORT_COLUMNS,
};
