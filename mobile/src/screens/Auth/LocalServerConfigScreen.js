/**
 * LocalServerConfigScreen - Configuration du serveur local
 * Permet de scanner ou entrer l'adresse du serveur du restaurant
 */

import React, { useState, useEffect } from 'react';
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

const LAST_SERVER_KEY = '@last_server_url';
const SAVED_SERVERS_KEY = '@saved_servers';

export default function LocalServerConfigScreen({ navigation }) {
  const [serverUrl, setServerUrl] = useState('');
  const [testing, setTesting] = useState(false);
  const [serverInfo, setServerInfo] = useState(null);
  const [savedServers, setSavedServers] = useState([]);
  const [showManualInput, setShowManualInput] = useState(false);

  useEffect(() => {
    loadSavedServers();
  }, []);

  const loadSavedServers = async () => {
    try {
      const saved = await AsyncStorage.getItem(SAVED_SERVERS_KEY);
      if (saved) {
        setSavedServers(JSON.parse(saved));
      }

      const lastServer = await AsyncStorage.getItem(LAST_SERVER_KEY);
      if (lastServer) {
        setServerUrl(lastServer);
      }
    } catch (error) {
      console.error('Erreur chargement serveurs:', error);
    }
  };

  const testConnection = async (url = serverUrl) => {
    if (!url.trim()) {
      Alert.alert('Erreur', 'Veuillez entrer l\'adresse du serveur');
      return;
    }

    // Formater l'URL
    let formattedUrl = url.trim();
    if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
      formattedUrl = `http://${formattedUrl}`;
    }
    formattedUrl = formattedUrl.replace(/\/$/, ''); // Enlever slash final

    setTesting(true);
    setServerInfo(null);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(`${formattedUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();

        // Essayer de récupérer plus d'infos
        let restaurantInfo = null;
        try {
          const infoResponse = await fetch(`${formattedUrl}/api/restaurant/info`);
          if (infoResponse.ok) {
            restaurantInfo = await infoResponse.json();
          }
        } catch (e) {
          // Ignorer si pas d'endpoint info
        }

        setServerInfo({
          url: formattedUrl,
          status: 'connected',
          restaurantName: restaurantInfo?.data?.name || restaurantInfo?.name || 'Restaurant',
          version: data.version,
        });

        setServerUrl(formattedUrl);

      } else {
        setServerInfo({
          url: formattedUrl,
          status: 'error',
          message: `Erreur ${response.status}`,
        });
      }

    } catch (error) {
      console.error('Erreur test connexion:', error);
      setServerInfo({
        url: formattedUrl,
        status: 'error',
        message: error.name === 'AbortError'
          ? 'Délai d\'attente dépassé'
          : 'Impossible de se connecter',
      });
    } finally {
      setTesting(false);
    }
  };

  const connectToServer = async () => {
    if (!serverInfo || serverInfo.status !== 'connected') {
      Alert.alert('Erreur', 'Veuillez d\'abord tester la connexion');
      return;
    }

    try {
      // Sauvegarder le serveur
      await AsyncStorage.setItem(LAST_SERVER_KEY, serverInfo.url);
      await AsyncStorage.setItem(LAST_MODE_KEY, 'local');

      // Ajouter aux serveurs sauvegardés
      const newSaved = [
        { url: serverInfo.url, name: serverInfo.restaurantName, lastUsed: Date.now() },
        ...savedServers.filter(s => s.url !== serverInfo.url),
      ].slice(0, 5); // Garder max 5 serveurs

      await AsyncStorage.setItem(SAVED_SERVERS_KEY, JSON.stringify(newSaved));

      // Naviguer vers le login local
      navigation.navigate('LocalLogin', {
        serverUrl: serverInfo.url,
        restaurantName: serverInfo.restaurantName,
      });

    } catch (error) {
      console.error('Erreur sauvegarde serveur:', error);
      Alert.alert('Erreur', 'Impossible de sauvegarder la configuration');
    }
  };

  const selectSavedServer = (server) => {
    setServerUrl(server.url);
    testConnection(server.url);
  };

  const removeSavedServer = async (url) => {
    const newSaved = savedServers.filter(s => s.url !== url);
    setSavedServers(newSaved);
    await AsyncStorage.setItem(SAVED_SERVERS_KEY, JSON.stringify(newSaved));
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
              <Icon name="server-network" size={40} color="#f59e0b" />
            </View>
            <Text style={styles.title}>Mode Local</Text>
            <Text style={styles.subtitle}>
              Connectez-vous au serveur du restaurant
            </Text>
          </View>

          {/* Serveurs sauvegardés */}
          {savedServers.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Serveurs récents</Text>
              {savedServers.map((server, index) => (
                <TouchableOpacity
                  key={index}
                  style={styles.savedServerCard}
                  onPress={() => selectSavedServer(server)}
                >
                  <View style={styles.savedServerIcon}>
                    <Icon name="server" size={24} color="#f59e0b" />
                  </View>
                  <View style={styles.savedServerInfo}>
                    <Text style={styles.savedServerName}>{server.name}</Text>
                    <Text style={styles.savedServerUrl}>{server.url}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.removeButton}
                    onPress={() => removeSavedServer(server.url)}
                  >
                    <Icon name="close" size={18} color="#9ca3af" />
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Input manuel */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {savedServers.length > 0 ? 'Ou entrez une nouvelle adresse' : 'Adresse du serveur'}
            </Text>

            <View style={styles.inputContainer}>
              <Icon name="web" size={20} color="#9ca3af" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="192.168.1.100:3000"
                placeholderTextColor="#9ca3af"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              {serverUrl.length > 0 && (
                <TouchableOpacity onPress={() => setServerUrl('')}>
                  <Icon name="close-circle" size={20} color="#9ca3af" />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[styles.testButton, testing && styles.buttonDisabled]}
              onPress={() => testConnection()}
              disabled={testing}
            >
              {testing ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Icon name="connection" size={20} color="#fff" />
                  <Text style={styles.testButtonText}>Tester la connexion</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Résultat du test */}
          {serverInfo && (
            <View style={[
              styles.resultCard,
              serverInfo.status === 'connected' ? styles.resultSuccess : styles.resultError
            ]}>
              <Icon
                name={serverInfo.status === 'connected' ? "check-circle" : "alert-circle"}
                size={32}
                color={serverInfo.status === 'connected' ? "#059669" : "#dc2626"}
              />
              <View style={styles.resultContent}>
                {serverInfo.status === 'connected' ? (
                  <>
                    <Text style={styles.resultTitle}>Connexion réussie !</Text>
                    <Text style={styles.resultRestaurant}>{serverInfo.restaurantName}</Text>
                    <Text style={styles.resultUrl}>{serverInfo.url}</Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.resultTitleError}>Échec de connexion</Text>
                    <Text style={styles.resultMessage}>{serverInfo.message}</Text>
                    <Text style={styles.resultUrl}>{serverInfo.url}</Text>
                  </>
                )}
              </View>
            </View>
          )}

          {/* Bouton continuer */}
          {serverInfo?.status === 'connected' && (
            <TouchableOpacity
              style={styles.connectButton}
              onPress={connectToServer}
            >
              <Text style={styles.connectButtonText}>Continuer</Text>
              <Icon name="arrow-right" size={20} color="#fff" />
            </TouchableOpacity>
          )}

          {/* Aide */}
          <View style={styles.helpSection}>
            <Icon name="help-circle-outline" size={20} color="#6b7280" />
            <Text style={styles.helpText}>
              L'adresse du serveur se trouve sur l'écran du PC où est installé ServeurPro.
              Elle ressemble à : 192.168.X.X:3000
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const LAST_MODE_KEY = '@last_connection_mode';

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
    fontSize: 14,
    color: '#6b7280',
    marginTop: 4,
    textAlign: 'center',
  },

  // Section
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },

  // Saved servers
  savedServerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  savedServerIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#fef3c7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  savedServerInfo: {
    flex: 1,
    marginLeft: 12,
  },
  savedServerName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
  },
  savedServerUrl: {
    fontSize: 13,
    color: '#6b7280',
    marginTop: 2,
  },
  removeButton: {
    padding: 8,
  },

  // Input
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1f2937',
  },

  // Test button
  testButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f59e0b',
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 12,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  testButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },

  // Result
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  resultSuccess: {
    backgroundColor: '#d1fae5',
  },
  resultError: {
    backgroundColor: '#fee2e2',
  },
  resultContent: {
    flex: 1,
    marginLeft: 12,
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#059669',
  },
  resultTitleError: {
    fontSize: 16,
    fontWeight: '600',
    color: '#dc2626',
  },
  resultRestaurant: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#065f46',
    marginTop: 4,
  },
  resultMessage: {
    fontSize: 14,
    color: '#991b1b',
    marginTop: 4,
  },
  resultUrl: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 4,
  },

  // Connect button
  connectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 16,
    marginBottom: 20,
  },
  connectButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginRight: 8,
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
