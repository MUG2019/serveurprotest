/**
 * Composant d'indicateur de connexion au serveur
 * Compact sur petits écrans (seulement le point)
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import colors from '../theme/colors';
import { isCompactHeader } from '../utils/responsive';

const ConnectionIndicator = ({ connected, compact = isCompactHeader }) => {
  // Mode compact: point + texte court
  if (compact) {
    return (
      <View style={[styles.compactContainer, connected ? styles.connected : styles.disconnected]}>
        <View style={[styles.dotCompact, connected ? styles.dotConnected : styles.dotDisconnected]} />
        <Text style={[styles.textCompact, connected ? styles.textConnected : styles.textDisconnected]}>
          {connected ? 'OK' : 'OFF'}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, connected ? styles.connected : styles.disconnected]}>
      <View style={[styles.dot, connected ? styles.dotConnected : styles.dotDisconnected]} />
      <Text style={[styles.text, connected ? styles.textConnected : styles.textDisconnected]}>
        {connected ? 'Connecté' : 'Déconnecté'}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  compactContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  connected: {
    backgroundColor: colors.success + '20',
  },
  disconnected: {
    backgroundColor: colors.error + '20',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotCompact: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
  },
  dotConnected: {
    backgroundColor: colors.success,
  },
  dotDisconnected: {
    backgroundColor: colors.error,
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
  },
  textCompact: {
    fontSize: 10,
    fontWeight: '700',
  },
  textConnected: {
    color: colors.success,
  },
  textDisconnected: {
    color: colors.error,
  },
});

export default ConnectionIndicator;
