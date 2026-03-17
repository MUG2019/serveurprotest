/**
 * LocalLoginScreen - Connexion locale avec PIN
 * Écran de connexion après configuration du serveur local
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';

const STORAGE_KEYS = {
  CURRENT_USER: '@current_user',
  SERVER_CONFIG: '@server_config',
  CONNECTION_MODE: '@connection_mode',
};

export default function LocalLoginScreen({ navigation, route, onLoginSuccess }) {
  const { serverUrl, restaurantName } = route.params || {};

  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [loadingUsers, setLoadingUsers] = useState(true);

  const pinInputRef = useRef(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoadingUsers(true);
      const response = await fetch(`${serverUrl}/api/users/active`);

      if (response.ok) {
        const data = await response.json();
        setUsers(data.data || data || []);
      } else {
        // Fallback : essayer un autre endpoint
        const fallbackResponse = await fetch(`${serverUrl}/api/users`);
        if (fallbackResponse.ok) {
          const fallbackData = await fallbackResponse.json();
          const activeUsers = (fallbackData.data || fallbackData || []).filter(u => u.is_active !== false);
          setUsers(activeUsers);
        }
      }
    } catch (error) {
      console.error('Erreur chargement utilisateurs:', error);
      Alert.alert(
        'Erreur de connexion',
        'Impossible de charger la liste des utilisateurs. Vérifiez que le serveur est démarré.',
        [
          { text: 'Réessayer', onPress: fetchUsers },
          { text: 'Retour', onPress: () => navigation.goBack() },
        ]
      );
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleUserSelect = (user) => {
    setSelectedUser(user);
    setPin('');
    setTimeout(() => {
      pinInputRef.current?.focus();
    }, 100);
  };

  const handleLogin = async () => {
    if (!selectedUser) {
      Alert.alert('Erreur', 'Veuillez sélectionner un utilisateur');
      return;
    }

    if (!pin.trim()) {
      Alert.alert('Erreur', 'Veuillez entrer votre PIN');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${serverUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: selectedUser.username,
          pin: pin,
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        // Sauvegarder la configuration
        await AsyncStorage.setItem(STORAGE_KEYS.SERVER_CONFIG, JSON.stringify({
          url: serverUrl,
          restaurantName: restaurantName,
        }));
        await AsyncStorage.setItem(STORAGE_KEYS.CONNECTION_MODE, 'local');

        // Sauvegarder l'utilisateur
        const userData = {
          ...data.user,
          token: data.token,
          serverUrl: serverUrl,
          connectionMode: 'local',
        };

        await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(userData));

        // Notifier le parent
        if (onLoginSuccess) {
          onLoginSuccess(userData);
        }
      } else {
        Alert.alert('Erreur', data.message || 'PIN incorrect');
        setPin('');
      }
    } catch (error) {
      console.error('Erreur login:', error);
      Alert.alert('Erreur', 'Impossible de se connecter au serveur');
    } finally {
      setLoading(false);
    }
  };

  const getRoleLabel = (role) => {
    const roles = {
      'admin': 'Administrateur',
      'server': 'Serveur',
      'kitchen': 'Cuisine',
      'stock_manager': 'Gestionnaire Stock',
      'cashier': 'Caissier',
    };
    return roles[role] || role;
  };

  const getRoleIcon = (role) => {
    const icons = {
      'admin': 'shield-account',
      'server': 'account-tie',
      'kitchen': 'chef-hat',
      'stock_manager': 'package-variant',
      'cashier': 'cash-register',
    };
    return icons[role] || 'account';
  };

  const getRoleColor = (role) => {
    const colors = {
      'admin': '#6366f1',
      'server': '#3b82f6',
      'kitchen': '#f59e0b',
      'stock_manager': '#10b981',
      'cashier': '#8b5cf6',
    };
    return colors[role] || '#6b7280';
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex1}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Header */}
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Icon name="arrow-left" size={24} color="#374151" />
            <Text style={styles.backText}>Retour</Text>
          </TouchableOpacity>

          <View style={styles.header}>
            <View style={styles.iconCircle}>
              <Icon name="account-group" size={40} color="#f59e0b" />
            </View>
            <Text style={styles.title}>Connexion</Text>
            <Text style={styles.subtitle}>{restaurantName}</Text>
            <View style={styles.serverBadge}>
              <Icon name="server" size={14} color="#6b7280" />
              <Text style={styles.serverUrl}>{serverUrl}</Text>
            </View>
          </View>

          {loadingUsers ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#f59e0b" />
              <Text style={styles.loadingText}>Chargement des utilisateurs...</Text>
            </View>
          ) : (
            <>
              {/* Liste des utilisateurs */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Sélectionnez votre profil</Text>

                {users.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Icon name="account-off" size={48} color="#d1d5db" />
                    <Text style={styles.emptyText}>Aucun utilisateur trouvé</Text>
                    <TouchableOpacity
                      style={styles.retryButton}
                      onPress={fetchUsers}
                    >
                      <Text style={styles.retryText}>Réessayer</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.usersGrid}>
                    {users.map((user) => (
                      <TouchableOpacity
                        key={user.id}
                        style={[
                          styles.userCard,
                          selectedUser?.id === user.id && styles.userCardSelected,
                        ]}
                        onPress={() => handleUserSelect(user)}
                      >
                        <View style={[
                          styles.userAvatar,
                          { backgroundColor: getRoleColor(user.role) + '20' }
                        ]}>
                          <Icon
                            name={getRoleIcon(user.role)}
                            size={28}
                            color={getRoleColor(user.role)}
                          />
                        </View>
                        <Text style={styles.userName}>{user.name || user.username}</Text>
                        <Text style={styles.userRole}>{getRoleLabel(user.role)}</Text>
                        {selectedUser?.id === user.id && (
                          <View style={styles.selectedBadge}>
                            <Icon name="check" size={14} color="#fff" />
                          </View>
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              {/* Entrée PIN */}
              {selectedUser && (
                <View style={styles.pinSection}>
                  <Text style={styles.pinLabel}>
                    Entrez le PIN de {selectedUser.name || selectedUser.username}
                  </Text>

                  <View style={styles.pinInputContainer}>
                    <Icon name="lock" size={20} color="#9ca3af" style={styles.pinIcon} />
                    <TextInput
                      ref={pinInputRef}
                      style={styles.pinInput}
                      value={pin}
                      onChangeText={setPin}
                      placeholder="****"
                      placeholderTextColor="#d1d5db"
                      secureTextEntry
                      keyboardType="numeric"
                      maxLength={6}
                      autoFocus
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.loginButton, loading && styles.buttonDisabled]}
                    onPress={handleLogin}
                    disabled={loading}
                  >
                    {loading ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <>
                        <Icon name="login" size={20} color="#fff" />
                        <Text style={styles.loginButtonText}>Se connecter</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}

          {/* Aide */}
          <View style={styles.helpSection}>
            <Icon name="information-outline" size={18} color="#6b7280" />
            <Text style={styles.helpText}>
              Sélectionnez votre profil et entrez votre PIN pour accéder à l'application.
              Si vous avez oublié votre PIN, contactez l'administrateur.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  flex1: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },

  // Header
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  backText: {
    marginLeft: 8,
    fontSize: 16,
    color: '#374151',
  },
  header: {
    alignItems: 'center',
    marginBottom: 30,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fef3c7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1f2937',
  },
  subtitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f59e0b',
    marginTop: 4,
  },
  serverBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 12,
  },
  serverUrl: {
    fontSize: 12,
    color: '#6b7280',
    marginLeft: 6,
  },

  // Loading
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 14,
    color: '#6b7280',
  },

  // Section
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 16,
  },

  // Empty state
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
    backgroundColor: '#fff',
    borderRadius: 12,
  },
  emptyText: {
    marginTop: 12,
    fontSize: 14,
    color: '#6b7280',
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#f59e0b',
    borderRadius: 8,
  },
  retryText: {
    color: '#fff',
    fontWeight: '600',
  },

  // Users grid
  usersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  userCard: {
    width: '48%',
    marginHorizontal: '1%',
    marginBottom: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  userCardSelected: {
    borderColor: '#f59e0b',
    backgroundColor: '#fffbeb',
  },
  userAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  userName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
    textAlign: 'center',
  },
  userRole: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  selectedBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#f59e0b',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // PIN section
  pinSection: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  pinLabel: {
    fontSize: 14,
    color: '#374151',
    marginBottom: 12,
    textAlign: 'center',
  },
  pinInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 16,
  },
  pinIcon: {
    marginRight: 10,
  },
  pinInput: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 24,
    fontWeight: '600',
    color: '#1f2937',
    textAlign: 'center',
    letterSpacing: 8,
  },
  loginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 14,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },

  // Help
  helpSection: {
    flexDirection: 'row',
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    padding: 14,
    marginTop: 10,
  },
  helpText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 13,
    color: '#6b7280',
    lineHeight: 18,
  },
});
