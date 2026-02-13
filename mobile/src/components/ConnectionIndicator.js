/**
 * Composant d'indicateur de connexion au serveur
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import colors from '../theme/colors';
import { isSmallScreen } from '../utils/responsive';

const ConnectionIndicator = ({ connected }) => {
  return (
    <View style={[styles.container, connected ? styles.connected : styles.disconnected]}>
      <View style={[styles.dot, connected ? styles.dotConnected : styles.dotDisconnected]} />
      <Text style={styles.text}>{connected ? 'Connecté' : 'Déconnecté'}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: isSmallScreen ? 6 : 12,
    paddingVertical: isSmallScreen ? 3 : 6,
    borderRadius: isSmallScreen ? 12 : 20,
  },
  connected: {
    backgroundColor: colors.success + '20',
  },
  disconnected: {
    backgroundColor: colors.error + '20',
  },
  dot: {
    width: isSmallScreen ? 6 : 8,
    height: isSmallScreen ? 6 : 8,
    borderRadius: isSmallScreen ? 3 : 4,
    marginRight: isSmallScreen ? 4 : 6,
  },
  dotConnected: {
    backgroundColor: colors.success,
  },
  dotDisconnected: {
    backgroundColor: colors.error,
  },
  text: {
    fontSize: isSmallScreen ? 9 : 12,
    fontWeight: '600',
  },
});

export default ConnectionIndicator;
