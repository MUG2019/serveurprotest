/**
 * Ecran de profil utilisateur
 * Accessible par tous les roles
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, Button, Card } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { isSmallScreen } from '../../utils/responsive';

const ProfileScreen = ({ navigation, currentUser, onLogout }) => {
  const getRoleLabel = (role) => {
    switch (role) {
      case 'admin':
        return 'Administrateur';
      case 'server':
        return 'Serveur';
      case 'kitchen':
        return 'Cuisine';
      case 'stock_manager':
        return 'Gestionnaire Stock';
      default:
        return role;
    }
  };

  const getRoleIcon = (role) => {
    switch (role) {
      case 'admin':
        return 'shield';
      case 'server':
        return 'user';
      case 'kitchen':
        return 'coffee';
      case 'stock_manager':
        return 'package';
      default:
        return 'user';
    }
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
        return '#9C27B0';
      default:
        return colors.textSecondary;
    }
  };

  const menuItems = [
    {
      id: 'edit-profile',
      icon: 'edit',
      label: 'Modifier mon profil',
      description: 'Nom, email, telephone',
      onPress: () => navigation.navigate('EditProfile'),
    },
    {
      id: 'change-password',
      icon: 'lock',
      label: 'Changer le mot de passe',
      description: 'Securiser votre compte',
      onPress: () => navigation.navigate('ChangePassword'),
    },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.accent} />
          <Text style={styles.backText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="user" size={20} color={colors.primary} />
          <Text style={styles.title}>Mon Profil</Text>
        </View>
        <View style={{ width: 80 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Profile Card */}
        <Card style={styles.profileCard}>
          <View style={[styles.avatarContainer, { backgroundColor: getRoleColor(currentUser?.role) + '20' }]}>
            <Icon name={getRoleIcon(currentUser?.role)} size={40} color={getRoleColor(currentUser?.role)} />
          </View>

          <Text style={styles.userName}>{currentUser?.full_name || currentUser?.username}</Text>
          <Text style={styles.userUsername}>@{currentUser?.username}</Text>

          <View style={[styles.roleBadge, { backgroundColor: getRoleColor(currentUser?.role) + '15' }]}>
            <Icon name={getRoleIcon(currentUser?.role)} size={14} color={getRoleColor(currentUser?.role)} />
            <Text style={[styles.roleText, { color: getRoleColor(currentUser?.role) }]}>
              {getRoleLabel(currentUser?.role)}
            </Text>
          </View>

          {/* Contact Info */}
          <View style={styles.contactSection}>
            {currentUser?.email && (
              <View style={styles.contactRow}>
                <Icon name="mail" size={16} color={colors.textMuted} />
                <Text style={styles.contactText}>{currentUser.email}</Text>
              </View>
            )}
            {currentUser?.phone && (
              <View style={styles.contactRow}>
                <Icon name="phone" size={16} color={colors.textMuted} />
                <Text style={styles.contactText}>{currentUser.phone}</Text>
              </View>
            )}
            {!currentUser?.email && !currentUser?.phone && (
              <Text style={styles.noContactText}>Aucune information de contact</Text>
            )}
          </View>
        </Card>

        {/* Menu Items */}
        <View style={styles.menuSection}>
          <Text style={styles.sectionTitle}>Parametres du compte</Text>

          {menuItems.map((item) => (
            <TouchableOpacity key={item.id} style={styles.menuItem} onPress={item.onPress}>
              <View style={styles.menuIconContainer}>
                <Icon name={item.icon} size={20} color={colors.accent} />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuDescription}>{item.description}</Text>
              </View>
              <Icon name="chevronRight" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Logout Button */}
        <View style={styles.logoutSection}>
          <Button
            title="Deconnexion"
            variant="outline"
            icon="logOut"
            onPress={onLogout}
            style={styles.logoutButton}
            textStyle={styles.logoutButtonText}
          />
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
  content: {
    padding: isSmallScreen ? spacing.sm : spacing.lg,
  },
  profileCard: {
    alignItems: 'center',
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  avatarContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  userName: {
    ...typography.h4,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  userUsername: {
    ...typography.body2,
    color: colors.textTertiary,
    marginBottom: spacing.md,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.round,
    marginBottom: spacing.lg,
  },
  roleText: {
    ...typography.body2,
    fontWeight: '600',
  },
  contactSection: {
    width: '100%',
    gap: spacing.sm,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
  },
  contactText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  noContactText: {
    ...typography.body2,
    color: colors.textMuted,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  menuSection: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  menuIconContainer: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  menuTextContainer: {
    flex: 1,
  },
  menuLabel: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  menuDescription: {
    ...typography.caption,
    color: colors.textMuted,
  },
  logoutSection: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  logoutButton: {
    borderColor: colors.error,
  },
  logoutButtonText: {
    color: colors.error,
  },
});

export default ProfileScreen;
