/**
 * Ecran de gestion des sauvegardes
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { Icon, Button, Card, Badge } from '../../components/ui';
import { isSmallScreen } from '../../utils/responsive';

const BackupsScreen = ({ navigation, currentUser }) => {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    loadBackups();
  }, []);

  const loadBackups = async () => {
    try {
            const response = await fetchFromServer(`/api/backups`);
      const data = await response.json();

      if (data.success) {
        setBackups(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les sauvegardes',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadBackups();
  }, []);

  const handleCreateBackup = async () => {
    setCreating(true);
    try {
            const response = await fetchFromServer(`/api/backups`, {
        method: 'POST',
        body: JSON.stringify({
          created_by: currentUser?.id || null,
          type: 'manual',
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Sauvegarde creee',
        });
        loadBackups();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de creer la sauvegarde',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleRestore = (backup) => {
    Alert.alert(
      'Restaurer',
      `Voulez-vous restaurer la sauvegarde du ${formatDate(backup.created_at)} ?\n\nAttention: Cela ecrasera les donnees actuelles.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Restaurer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/backups/${backup.id}/restore`, {
                method: 'POST',
              });

              const data = await response.json();

              if (data.success) {
                Alert.alert(
                  'Restauration reussie',
                  'Les donnees ont ete restaurees. L\'application va se recharger.',
                  [{ text: 'OK' }]
                );
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: 'Impossible de restaurer',
              });
            }
          },
        },
      ]
    );
  };

  const handleDelete = (backup) => {
    Alert.alert(
      'Supprimer',
      'Voulez-vous supprimer cette sauvegarde ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/backups/${backup.id}`, {
                method: 'DELETE',
              });

              const data = await response.json();

              if (data.success) {
                Toast.show({ type: 'success', text1: 'Supprime' });
                loadBackups();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: 'Impossible de supprimer',
              });
            }
          },
        },
      ]
    );
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatSize = (bytes) => {
    if (!bytes) return 'N/A';
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    const mb = kb / 1024;
    return `${mb.toFixed(1)} MB`;
  };

  const renderBackup = ({ item }) => (
    <Card style={styles.backupCard}>
      <View style={styles.backupInfo}>
        <View style={styles.backupHeader}>
          <Icon name="hardDrive" size={28} color={colors.primary} />
          <View>
            <Text style={styles.backupDate}>{formatDate(item.created_at)}</Text>
            <Text style={styles.backupMeta}>
              {item.type === 'manual' ? 'Manuelle' : 'Automatique'} - {formatSize(item.size_bytes)}
            </Text>
          </View>
        </View>
        {item.filename && (
          <Text style={styles.backupFilename} numberOfLines={1}>
            {item.filename}
          </Text>
        )}
      </View>
      <View style={styles.backupActions}>
        <Button
          variant="success"
          onPress={() => handleRestore(item)}
        >
          Restaurer
        </Button>
        <TouchableOpacity style={styles.deleteButton} onPress={() => handleDelete(item)}>
          <Icon name="trash2" size={16} color={colors.error} />
        </TouchableOpacity>
      </View>
    </Card>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <Icon name="loader" size={48} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
          <Icon name="save" size={20} color={colors.primary} />
          <Text style={styles.title}>Sauvegardes</Text>
        </View>
        <Button
          icon="plus"
          onPress={handleCreateBackup}
          disabled={creating}
        >
          {creating ? '...' : 'Creer'}
        </Button>
      </View>

      {/* Info */}
      <View style={styles.infoCard}>
        <Icon name="info" size={20} color={colors.info} />
        <Text style={styles.infoText}>
          Les sauvegardes permettent de restaurer l'etat de la base de donnees.
          Creez des sauvegardes regulieres pour proteger vos donnees.
        </Text>
      </View>

      <FlatList
        data={backups}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderBackup}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="folder" size={48} color={colors.textSecondary} />
            <Text style={styles.emptyText}>Aucune sauvegarde</Text>
            <Text style={styles.emptySubText}>
              Cliquez sur "+ Creer" pour creer votre premiere sauvegarde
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
  title: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  infoCard: {
    flexDirection: 'row',
    margin: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.infoBg,
    borderRadius: borderRadius.lg,
    gap: spacing.md,
  },
  infoText: {
    ...typography.body2,
    color: colors.info,
    flex: 1,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: 0,
  },
  backupCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  backupInfo: {
    flex: 1,
  },
  backupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  backupDate: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  backupMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  backupFilename: {
    ...typography.mono,
    color: colors.textTertiary,
    marginTop: spacing.sm,
    fontSize: 11,
  },
  backupActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  deleteButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.errorBg,
    borderRadius: borderRadius.md,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textTertiary,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
});

export default BackupsScreen;
