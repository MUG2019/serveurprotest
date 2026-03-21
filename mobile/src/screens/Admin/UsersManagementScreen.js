/**
 * Ecran de gestion des utilisateurs
 * Design moderne et epure
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  Alert,
  Switch,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const UsersManagementScreen = ({ navigation }) => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    full_name: '',
    role: 'server',
    email: '',
    phone: '',
    is_active: true,
  });

  const roles = [
    { value: 'admin', label: 'Administrateur', icon: 'shield' },
    { value: 'server', label: 'Serveur', icon: 'user' },
    { value: 'kitchen', label: 'Cuisine', icon: 'coffee' },
    { value: 'stock_manager', label: 'Stock', icon: 'package' },
  ];

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
            const response = await fetchFromServer(`/api/users`);
      const data = await response.json();

      if (data.success) {
        setUsers(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les utilisateurs',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadUsers();
  }, []);

  const handleAdd = () => {
    setEditingUser(null);
    setFormData({
      username: '',
      password: '',
      full_name: '',
      role: 'server',
      email: '',
      phone: '',
      is_active: true,
    });
    setShowModal(true);
  };

  const handleEdit = (user) => {
    setEditingUser(user);
    setFormData({
      username: user.username,
      password: '', // Ne pas pre-remplir le mot de passe
      full_name: user.full_name || '',
      role: user.role || 'server',
      email: user.email || '',
      phone: user.phone || '',
      is_active: user.is_active !== 0,
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!formData.username.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom d\'utilisateur est requis',
      });
      return;
    }

    if (!editingUser && !formData.password) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le mot de passe est requis',
      });
      return;
    }

    setSaving(true);
    try {
      const url = editingUser
        ? `/api/users/${editingUser.id}`
        : `/api/users`;

      const payload = {
        username: formData.username.trim(),
        full_name: formData.full_name.trim(),
        role: formData.role,
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        is_active: formData.is_active ? 1 : 0,
      };

      // N'ajouter le mot de passe que s'il est fourni
      if (formData.password) {
        payload.password = formData.password;
      }

      const response = await fetchFromServer(url, {
        method: editingUser ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingUser ? 'Utilisateur modifie' : 'Utilisateur cree',
        });
        setShowModal(false);
        loadUsers();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      // Fermer le modal et afficher l'erreur
      setShowModal(false);
      Alert.alert(
        'Erreur',
        error.message || 'Impossible de sauvegarder',
        [{ text: 'OK' }]
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (user) => {
    Alert.alert(
      'Supprimer',
      `Voulez-vous supprimer "${user.username}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/users/${user.id}`, {
                method: 'DELETE',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({ type: 'success', text1: 'Supprime' });
                loadUsers();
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

  const getRoleLabel = (role) => {
    const found = roles.find((r) => r.value === role);
    return found?.label || role;
  };

  const getRoleIcon = (role) => {
    const found = roles.find((r) => r.value === role);
    return found?.icon || 'user';
  };

  const getRoleColor = (role) => {
    switch (role) {
      case 'admin':
        return colors.primary;
      case 'server':
        return colors.success;
      case 'kitchen':
        return colors.warning;
      case 'stock_manager':
        return '#9C27B0'; // Violet pour le gestionnaire de stock
      default:
        return colors.textSecondary;
    }
  };

  const renderUser = ({ item }) => (
    <Card style={styles.userCard}>
      <View style={styles.userInfo}>
        <View style={styles.userHeader}>
          <View style={[styles.avatarContainer, { backgroundColor: getRoleColor(item.role) + '20' }]}>
            <Icon name={getRoleIcon(item.role)} size={20} color={getRoleColor(item.role)} />
          </View>
          <View style={styles.userNameContainer}>
            <View style={styles.nameRow}>
              <Text style={styles.userName}>{item.full_name || item.username}</Text>
              <View style={[styles.statusDot, item.is_active ? styles.activeDot : styles.inactiveDot]} />
            </View>
            <Text style={styles.userUsername}>@{item.username}</Text>
          </View>
        </View>
        <View style={styles.userDetails}>
          <Badge
            variant="outline"
            size="sm"
            style={{ backgroundColor: getRoleColor(item.role) + '15', borderColor: getRoleColor(item.role) }}
          >
            <View style={styles.badgeContent}>
              <Icon name={getRoleIcon(item.role)} size={10} color={getRoleColor(item.role)} />
              <Text style={[styles.roleText, { color: getRoleColor(item.role) }]}>
                {getRoleLabel(item.role)}
              </Text>
            </View>
          </Badge>
          {item.email && (
            <View style={styles.contactRow}>
              <Icon name="mail" size={12} color={colors.textMuted} />
              <Text style={styles.userContact}>{item.email}</Text>
            </View>
          )}
          {item.phone && (
            <View style={styles.contactRow}>
              <Icon name="phone" size={12} color={colors.textMuted} />
              <Text style={styles.userContact}>{item.phone}</Text>
            </View>
          )}
        </View>
      </View>
      <View style={styles.userActions}>
        <TouchableOpacity style={styles.editBtn} onPress={() => handleEdit(item)}>
          <Icon name="edit" size={14} color={colors.accent} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)}>
          <Icon name="trash" size={14} color={colors.error} />
        </TouchableOpacity>
      </View>
    </Card>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Icon name="loader" size={40} color={colors.accent} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.accent} />
          <Text style={styles.backText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="users" size={20} color={colors.primary} />
          <Text style={styles.title}>Utilisateurs</Text>
        </View>
        <Button title="Ajouter" size="sm" icon="plus" onPress={handleAdd} />
      </View>

      {/* Stats Card */}
      <Card style={styles.statsCard}>
        <View style={styles.statsIconContainer}>
          <Icon name="users" size={24} color={colors.primary} />
        </View>
        <View style={styles.statsInfo}>
          <Text style={styles.statsLabel}>Total des utilisateurs</Text>
          <Text style={styles.statsValue}>{users.length}</Text>
        </View>
        <View style={styles.statsDetails}>
          <View style={styles.statItem}>
            <View style={[styles.miniDot, { backgroundColor: colors.success }]} />
            <Text style={styles.statItemText}>{users.filter(u => u.is_active).length} actifs</Text>
          </View>
          <View style={styles.statItem}>
            <View style={[styles.miniDot, { backgroundColor: colors.error }]} />
            <Text style={styles.statItemText}>{users.filter(u => !u.is_active).length} inactifs</Text>
          </View>
        </View>
      </Card>

      <FlatList
        data={users}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderUser}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="users" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucun utilisateur</Text>
            <Text style={styles.emptySubText}>Ajoutez votre premier utilisateur</Text>
          </View>
        }
      />

      {/* Modal */}
      <Modal
        visible={showModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <ScrollView
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Card style={styles.modalContent}>
              <View style={styles.modalHeaderRow}>
                <TouchableOpacity
                  onPress={() => setShowModal(false)}
                  style={styles.modalCloseButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Icon name="x" size={24} color={colors.textSecondary} />
                </TouchableOpacity>
                <View style={{ flex: 1 }} />
              </View>
              <View style={styles.modalHeader}>
                <Icon name={editingUser ? 'edit' : 'user-plus'} size={24} color={colors.accent} />
                <Text style={styles.modalTitle}>
                  {editingUser ? 'Modifier l\'utilisateur' : 'Nouvel utilisateur'}
                </Text>
              </View>

              <Input
                label="Nom d'utilisateur *"
                value={formData.username}
                onChangeText={(text) => setFormData({ ...formData, username: text })}
                placeholder="Ex: jean.dupont"
                autoCapitalize="none"
                leftIcon="user"
              />

              <Input
                label={editingUser ? 'Mot de passe (laisser vide pour ne pas changer)' : 'Mot de passe *'}
                value={formData.password}
                onChangeText={(text) => setFormData({ ...formData, password: text })}
                placeholder="********"
                secureTextEntry
                leftIcon="lock"
              />

              <Input
                label="Nom complet"
                value={formData.full_name}
                onChangeText={(text) => setFormData({ ...formData, full_name: text })}
                placeholder="Ex: Jean Dupont"
                leftIcon="user"
              />

              <Text style={styles.label}>Role</Text>
              <View style={styles.rolesRow}>
                {roles.map((role) => (
                  <TouchableOpacity
                    key={role.value}
                    style={[
                      styles.roleButton,
                      formData.role === role.value && styles.roleButtonActive,
                    ]}
                    onPress={() => setFormData({ ...formData, role: role.value })}
                  >
                    <Icon
                      name={role.icon}
                      size={14}
                      color={formData.role === role.value ? colors.textWhite : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.roleButtonText,
                        formData.role === role.value && styles.roleButtonTextActive,
                      ]}
                    >
                      {role.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Input
                label="Email"
                value={formData.email}
                onChangeText={(text) => setFormData({ ...formData, email: text })}
                placeholder="email@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                leftIcon="mail"
              />

              <Input
                label="Telephone"
                value={formData.phone}
                onChangeText={(text) => setFormData({ ...formData, phone: text })}
                placeholder="+224 XX XX XX XX"
                keyboardType="phone-pad"
                leftIcon="phone"
              />

              <View style={styles.switchRow}>
                <View style={styles.switchLabelContainer}>
                  <Icon name="checkCircle" size={16} color={formData.is_active ? colors.success : colors.textMuted} />
                  <Text style={styles.switchLabel}>Compte actif</Text>
                </View>
                <Switch
                  value={formData.is_active}
                  onValueChange={(value) => setFormData({ ...formData, is_active: value })}
                  trackColor={{ false: colors.border, true: colors.primaryLight }}
                  thumbColor={formData.is_active ? colors.primary : colors.textLight}
                />
              </View>

              <View style={styles.modalButtons}>
                <Button
                  title="Annuler"
                  variant="outline"
                  onPress={() => setShowModal(false)}
                  style={styles.cancelButton}
                />
                <Button
                  title={saving ? 'Enregistrement...' : 'Enregistrer'}
                  onPress={handleSave}
                  loading={saving}
                  disabled={saving}
                  icon="check"
                  style={styles.saveButton}
                />
              </View>
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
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
    gap: spacing.md,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: isSmallScreen ? spacing.sm : spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  backText: {
    ...typography.body2,
    color: colors.accent,
    fontWeight: '600',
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
  statsCard: {
    margin: isSmallScreen ? spacing.sm : spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.primaryBg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsIconContainer: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.round,
    backgroundColor: colors.primary + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  statsInfo: {
    flex: 1,
  },
  statsLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  statsValue: {
    ...typography.h4,
    color: colors.primary,
    fontWeight: '700',
  },
  statsDetails: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  miniDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statItemText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  listContent: {
    padding: isSmallScreen ? spacing.sm : spacing.lg,
    paddingTop: spacing.sm,
  },
  userCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  userInfo: {
    flex: 1,
  },
  userHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  avatarContainer: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userNameContainer: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  userName: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  activeDot: {
    backgroundColor: colors.success,
  },
  inactiveDot: {
    backgroundColor: colors.error,
  },
  userUsername: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  userDetails: {
    marginLeft: 44 + spacing.md,
    gap: spacing.xs,
  },
  badgeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  roleText: {
    ...typography.caption,
    fontWeight: '600',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  userContact: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  userActions: {
    justifyContent: 'center',
    gap: spacing.sm,
  },
  editBtn: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.round,
    backgroundColor: colors.errorBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    gap: spacing.md,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textMuted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    paddingTop: spacing.xxxl,
  },
  modalContent: {
    padding: spacing.lg,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  rolesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  roleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  roleButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  roleButtonText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  roleButtonTextActive: {
    color: colors.textWhite,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  switchLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  switchLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelButton: {
    flex: 1,
  },
  saveButton: {
    flex: 1,
  },
});

export default UsersManagementScreen;
