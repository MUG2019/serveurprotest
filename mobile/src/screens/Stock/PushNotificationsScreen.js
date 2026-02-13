/**
 * Ecran de gestion des notifications push
 * Configuration des categories de notifications et historique
 * API: GET /api/stock/notifications
 *      POST /api/stock/notifications/check
 *      POST /api/stock/notifications/read-all
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  Switch,
  ActivityIndicator,
  SectionList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const STORAGE_KEY_PUSH_ENABLED = '@push_notifications_enabled';
const STORAGE_KEY_CATEGORIES = '@push_notification_categories';

const NOTIFICATION_CATEGORIES = [
  { key: 'stock_bas', label: 'Stock bas', icon: 'package', description: 'Alerte quand le stock passe sous le seuil minimum' },
  { key: 'rupture', label: 'Rupture de stock', icon: 'alertCircle', description: 'Alerte quand un ingredient est en rupture' },
  { key: 'expiration', label: 'Expiration', icon: 'clock', description: 'Alerte avant expiration des lots' },
  { key: 'commande_auto', label: 'Commande automatique', icon: 'shoppingCart', description: 'Notification de commandes generees automatiquement' },
  { key: 'approbation', label: 'Approbation requise', icon: 'checkCircle', description: 'Notification pour les actions a approuver' },
];

const NOTIFICATION_TYPE_ICONS = {
  low_stock: { icon: 'package', color: colors.warning },
  out_of_stock: { icon: 'alertCircle', color: colors.error },
  expiring: { icon: 'clock', color: colors.error },
  order_pending: { icon: 'shoppingCart', color: colors.info },
  approval: { icon: 'checkCircle', color: colors.primary },
  default: { icon: 'bell', color: colors.primary },
};

const PushNotificationsScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [categorySettings, setCategorySettings] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [expoConfigured, setExpoConfigured] = useState(true);

  useEffect(() => {
    loadSettings();
    loadData();
    checkExpoNotifications();
  }, []);

  const checkExpoNotifications = async () => {
    try {
      const Notifications = require('expo-notifications');
      const { status } = await Notifications.getPermissionsAsync();
      setExpoConfigured(status === 'granted');
    } catch {
      setExpoConfigured(false);
    }
  };

  const loadSettings = async () => {
    try {
      const [enabledStr, categoriesStr] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEY_PUSH_ENABLED),
        AsyncStorage.getItem(STORAGE_KEY_CATEGORIES),
      ]);

      if (enabledStr !== null) {
        setPushEnabled(JSON.parse(enabledStr));
      }

      if (categoriesStr !== null) {
        setCategorySettings(JSON.parse(categoriesStr));
      } else {
        // Default all categories to enabled
        const defaults = {};
        NOTIFICATION_CATEGORIES.forEach((cat) => {
          defaults[cat.key] = true;
        });
        setCategorySettings(defaults);
      }
    } catch (error) {
      console.error('Erreur chargement parametres:', error);
    }
  };

  const loadData = async () => {
    try {
      const response = await fetchFromServer('/api/stock/notifications');
      const data = await response.json();

      if (data.success) {
        setNotifications(data.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement notifications:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les notifications',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const togglePushEnabled = async (value) => {
    setPushEnabled(value);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_PUSH_ENABLED, JSON.stringify(value));
      Toast.show({
        type: 'success',
        text1: value ? 'Notifications activees' : 'Notifications desactivees',
        visibilityTime: 1500,
      });
    } catch (error) {
      console.error('Erreur sauvegarde:', error);
    }
  };

  const toggleCategory = async (key, value) => {
    const updated = { ...categorySettings, [key]: value };
    setCategorySettings(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(updated));
    } catch (error) {
      console.error('Erreur sauvegarde categorie:', error);
    }
  };

  const handleCheckNotifications = async () => {
    setChecking(true);
    try {
      const response = await fetchFromServer('/api/stock/notifications/check', {
        method: 'POST',
      });
      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Verification terminee',
          text2: `${data.data?.new_count || 0} nouvelle(s) notification(s)`,
        });
        loadData();
      } else {
        throw new Error(data.error || 'Erreur de verification');
      }
    } catch (error) {
      console.error('Erreur check:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message,
      });
    } finally {
      setChecking(false);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingRead(true);
    try {
      const response = await fetchFromServer('/api/stock/notifications/read-all', {
        method: 'POST',
      });

      if (response.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Toutes les notifications marquees comme lues',
        });
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de marquer comme lues',
      });
    } finally {
      setMarkingRead(false);
    }
  };

  const getNotifTypeConfig = (type) => {
    return NOTIFICATION_TYPE_ICONS[type] || NOTIFICATION_TYPE_ICONS.default;
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const renderHeader = () => (
    <View>
      {/* Expo warning */}
      {!expoConfigured && (
        <View style={styles.warningBanner}>
          <Icon name="alertTriangle" size={18} color={colors.warning} />
          <Text style={styles.warningText}>
            expo-notifications n'est pas configure. Installez et configurez expo-notifications pour recevoir des notifications push.
          </Text>
        </View>
      )}

      {/* Master toggle */}
      <Card style={styles.settingCard}>
        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Icon name="bell" size={20} color={colors.primary} />
            <View style={styles.settingTextCol}>
              <Text style={styles.settingLabel}>Notifications push</Text>
              <Text style={styles.settingDescription}>
                Activer ou desactiver toutes les notifications
              </Text>
            </View>
          </View>
          <Switch
            value={pushEnabled}
            onValueChange={togglePushEnabled}
            trackColor={{ false: colors.border, true: colors.primary + '60' }}
            thumbColor={pushEnabled ? colors.primary : colors.textSecondary}
          />
        </View>
      </Card>

      {/* Category toggles */}
      {pushEnabled && (
        <View style={styles.categoriesSection}>
          <Text style={styles.sectionTitle}>Categories</Text>
          {NOTIFICATION_CATEGORIES.map((cat) => (
            <Card key={cat.key} style={styles.categoryCard}>
              <View style={styles.settingRow}>
                <View style={styles.settingInfo}>
                  <Icon name={cat.icon} size={18} color={colors.textSecondary} />
                  <View style={styles.settingTextCol}>
                    <Text style={styles.categoryLabel}>{cat.label}</Text>
                    <Text style={styles.categoryDescription}>{cat.description}</Text>
                  </View>
                </View>
                <Switch
                  value={categorySettings[cat.key] !== false}
                  onValueChange={(val) => toggleCategory(cat.key, val)}
                  trackColor={{ false: colors.border, true: colors.primary + '60' }}
                  thumbColor={categorySettings[cat.key] !== false ? colors.primary : colors.textSecondary}
                />
              </View>
            </Card>
          ))}
        </View>
      )}

      {/* Actions */}
      <View style={styles.actionsRow}>
        <Button
          title={checking ? 'Verification...' : 'Verifier les notifications'}
          onPress={handleCheckNotifications}
          disabled={checking}
          style={styles.actionBtn}
        />
        {unreadCount > 0 && (
          <Button
            title={markingRead ? 'En cours...' : 'Tout marquer lu'}
            variant="outline"
            onPress={handleMarkAllRead}
            disabled={markingRead}
            style={styles.actionBtn}
          />
        )}
      </View>

      {/* Recent notifications header */}
      <View style={styles.recentHeader}>
        <Text style={styles.sectionTitle}>Notifications recentes</Text>
        {unreadCount > 0 && (
          <Badge text={`${unreadCount} non lue(s)`} color={colors.primary} />
        )}
      </View>
    </View>
  );

  const renderNotifItem = ({ item }) => {
    const typeConfig = getNotifTypeConfig(item.type);

    return (
      <Card style={[styles.notifCard, !item.is_read && styles.notifCardUnread]}>
        <View style={styles.notifRow}>
          <View style={[styles.notifIcon, { backgroundColor: typeConfig.color + '20' }]}>
            <Icon name={typeConfig.icon} size={18} color={typeConfig.color} />
          </View>
          <View style={styles.notifContent}>
            <Text style={styles.notifTitle}>{item.title}</Text>
            {item.message && (
              <Text style={styles.notifMessage} numberOfLines={2}>
                {item.message}
              </Text>
            )}
            <Text style={styles.notifTime}>
              {new Date(item.created_at).toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>
          {!item.is_read && <View style={styles.unreadDot} />}
        </View>
      </Card>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="bell" size={20} color={colors.primary} />
          <Text style={styles.title}>Notifications push</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderNotifItem}
        ListHeaderComponent={renderHeader}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="bell" size={48} color={colors.textSecondary} />
            <Text style={styles.emptyText}>Aucune notification</Text>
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
  listContent: {
    paddingBottom: spacing.xxl,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.warning + '15',
    padding: spacing.md,
    margin: spacing.md,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
  },
  warningText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
    lineHeight: 18,
  },
  settingCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: spacing.md,
  },
  settingTextCol: {
    marginLeft: spacing.sm,
    flex: 1,
  },
  settingLabel: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  settingDescription: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  categoriesSection: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  categoryCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  categoryLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  categoryDescription: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.sm,
  },
  actionBtn: {
    flex: 1,
  },
  recentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  notifCard: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  notifCardUnread: {
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  notifIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifContent: {
    flex: 1,
    marginLeft: spacing.sm,
  },
  notifTitle: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  notifMessage: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  notifTime: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
    marginLeft: spacing.xs,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
});

export default PushNotificationsScreen;
