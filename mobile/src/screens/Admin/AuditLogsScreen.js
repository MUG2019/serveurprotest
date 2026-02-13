/**
 * Ecran de consultation des logs d'audit
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const AuditLogsScreen = ({ navigation }) => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [logType, setLogType] = useState('audit'); // 'audit' ou 'activity'

  useEffect(() => {
    loadLogs();
  }, [logType]);

  const loadLogs = async () => {
    try {
      const endpoint = logType === 'audit' ? '/api/audit-logs' : '/api/activity-logs';
      const response = await fetchFromServer(`${endpoint}?limit=100`);
      const data = await response.json();

      if (data.success) {
        setLogs(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les logs',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadLogs();
  }, [logType]);

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const getActionIcon = (action) => {
    if (!action) return '📝';
    const actionLower = action.toLowerCase();
    if (actionLower.includes('create') || actionLower.includes('insert')) return '➕';
    if (actionLower.includes('update') || actionLower.includes('edit')) return '✏️';
    if (actionLower.includes('delete') || actionLower.includes('remove')) return '🗑️';
    if (actionLower.includes('login')) return '🔐';
    if (actionLower.includes('logout')) return '🚪';
    if (actionLower.includes('backup')) return '💾';
    if (actionLower.includes('restore')) return '🔄';
    return '📝';
  };

  const getActionColor = (action) => {
    if (!action) return colors.textSecondary;
    const actionLower = action.toLowerCase();
    if (actionLower.includes('create') || actionLower.includes('insert')) return colors.success;
    if (actionLower.includes('update') || actionLower.includes('edit')) return colors.warning;
    if (actionLower.includes('delete') || actionLower.includes('remove')) return colors.error;
    return colors.info;
  };

  const renderLog = ({ item }) => (
    <View style={styles.logCard}>
      <View style={styles.logLeft}>
        <Text style={styles.logIcon}>{getActionIcon(item.action)}</Text>
      </View>
      <View style={styles.logContent}>
        <View style={styles.logHeader}>
          <Text style={[styles.logAction, { color: getActionColor(item.action) }]}>
            {item.action || 'Action'}
          </Text>
          <Text style={styles.logDate}>{formatDate(item.created_at)}</Text>
        </View>
        {item.entity_type && (
          <Text style={styles.logEntity}>
            {item.entity_type} {item.entity_id ? `#${item.entity_id}` : ''}
          </Text>
        )}
        {item.user_id && (
          <Text style={styles.logUser}>Par: {item.username || `User #${item.user_id}`}</Text>
        )}
        {item.details && (
          <Text style={styles.logDetails} numberOfLines={2}>
            {typeof item.details === 'string' ? item.details : JSON.stringify(item.details)}
          </Text>
        )}
        {item.ip_address && (
          <Text style={styles.logIp}>IP: {item.ip_address}</Text>
        )}
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>← Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>📜 Logs</Text>
        <View style={{ width: 60 }} />
      </View>

      {/* Type selector */}
      <View style={styles.typeSelector}>
        <TouchableOpacity
          style={[styles.typeButton, logType === 'audit' && styles.typeButtonActive]}
          onPress={() => setLogType('audit')}
        >
          <Text style={[styles.typeButtonText, logType === 'audit' && styles.typeButtonTextActive]}>
            Audit
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.typeButton, logType === 'activity' && styles.typeButtonActive]}
          onPress={() => setLogType('activity')}
        >
          <Text style={[styles.typeButtonText, logType === 'activity' && styles.typeButtonTextActive]}>
            Activite
          </Text>
        </TouchableOpacity>
      </View>

      {/* Legende */}
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <Text style={[styles.legendDot, { color: colors.success }]}>●</Text>
          <Text style={styles.legendText}>Creation</Text>
        </View>
        <View style={styles.legendItem}>
          <Text style={[styles.legendDot, { color: colors.warning }]}>●</Text>
          <Text style={styles.legendText}>Modification</Text>
        </View>
        <View style={styles.legendItem}>
          <Text style={[styles.legendDot, { color: colors.error }]}>●</Text>
          <Text style={styles.legendText}>Suppression</Text>
        </View>
      </View>

      <FlatList
        data={logs}
        keyExtractor={(item, index) => item.id?.toString() || index.toString()}
        renderItem={renderLog}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyText}>Aucun log</Text>
            <Text style={styles.emptySubText}>
              Les actions seront enregistrees ici
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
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
    ...shadows.sm,
  },
  backButton: {
    padding: spacing.sm,
  },
  backText: {
    ...typography.body1,
    color: colors.primary,
  },
  title: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  typeSelector: {
    flexDirection: 'row',
    padding: spacing.lg,
    gap: spacing.md,
  },
  typeButton: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  typeButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  typeButtonText: {
    ...typography.button,
    color: colors.textSecondary,
  },
  typeButtonTextActive: {
    color: colors.textWhite,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xl,
    paddingBottom: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendDot: {
    fontSize: 12,
  },
  legendText: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: 0,
  },
  logCard: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  logLeft: {
    marginRight: spacing.md,
  },
  logIcon: {
    fontSize: 24,
  },
  logContent: {
    flex: 1,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  logAction: {
    ...typography.label,
    fontWeight: '600',
  },
  logDate: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  logEntity: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  logUser: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  logDetails: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xs,
    fontStyle: 'italic',
  },
  logIp: {
    ...typography.mono,
    color: colors.textTertiary,
    marginTop: spacing.xs,
    fontSize: 10,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textTertiary,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
});

export default AuditLogsScreen;
