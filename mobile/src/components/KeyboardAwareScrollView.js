/**
 * Composant ScrollView avec gestion du clavier
 * Permet aux utilisateurs de voir les champs de saisie même quand le clavier est ouvert
 */

import React from 'react';
import {
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native';

const KeyboardAwareScrollView = ({
  children,
  style,
  contentContainerStyle,
  extraHeight = 100,
  ...props
}) => {
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <ScrollView
        style={[styles.scrollView, style]}
        contentContainerStyle={contentContainerStyle}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={true}
        bounces={true}
        {...props}
      >
        {children}
        {/* Espace supplémentaire pour le clavier */}
        <View style={{ height: extraHeight }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
});

export default KeyboardAwareScrollView;
