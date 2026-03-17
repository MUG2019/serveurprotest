/**
 * Composant DatePicker
 * Selecteur de date natif pour iOS et Android
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  Platform,
  StyleSheet,
  Pressable,
  SafeAreaView,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

import Icon from './Icon';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';

const DatePicker = ({
  value,
  onChange,
  label,
  placeholder = 'Selectionner une date',
  minDate,
  maxDate,
  mode = 'date', // 'date', 'time', 'datetime'
  style,
  disabled = false,
}) => {
  const [showPicker, setShowPicker] = useState(false);
  const [tempDate, setTempDate] = useState(value ? new Date(value) : new Date());

  const formatDate = (date) => {
    if (!date) return '';
    const d = new Date(date);
    if (mode === 'time') {
      return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }
    if (mode === 'datetime') {
      return d.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const handleChange = (event, selectedDate) => {
    if (selectedDate) {
      setTempDate(selectedDate);
    }
  };

  const handleConfirm = () => {
    setShowPicker(false);
    onChange(tempDate.toISOString().split('T')[0]);
  };

  const handleCancel = () => {
    setShowPicker(false);
    setTempDate(value ? new Date(value) : new Date());
  };

  const openPicker = () => {
    if (!disabled) {
      setTempDate(value ? new Date(value) : new Date());
      setShowPicker(true);
    }
  };

  return (
    <View style={[styles.container, style]}>
      {label && <Text style={styles.label}>{label}</Text>}

      <TouchableOpacity
        style={[styles.input, disabled && styles.inputDisabled]}
        onPress={openPicker}
        activeOpacity={0.7}
        disabled={disabled}
      >
        <Text style={[styles.inputText, !value && styles.placeholder]}>
          {value ? formatDate(value) : placeholder}
        </Text>
        <Icon name="calendar" size={18} color={colors.textSecondary} />
      </TouchableOpacity>

      {/* Modal pour iOS et Android */}
      <Modal
        visible={showPicker}
        transparent={true}
        animationType="slide"
        statusBarTranslucent={true}
        onRequestClose={handleCancel}
      >
        <View style={styles.modalContainer}>
          {/* Backdrop */}
          <Pressable style={styles.modalBackdrop} onPress={handleCancel} />

          {/* Content */}
          <SafeAreaView style={styles.modalContentWrapper}>
            <View style={styles.modalContent}>
              {/* Header */}
              <View style={styles.modalHeader}>
                <TouchableOpacity onPress={handleCancel} style={styles.headerButton}>
                  <Text style={styles.cancelText}>Annuler</Text>
                </TouchableOpacity>
                <Text style={styles.modalTitle}>
                  {mode === 'time' ? 'Sélectionner l\'heure' : 'Sélectionner la date'}
                </Text>
                <TouchableOpacity onPress={handleConfirm} style={styles.headerButton}>
                  <Text style={styles.confirmText}>OK</Text>
                </TouchableOpacity>
              </View>

              {/* Picker */}
              <View style={styles.pickerContainer}>
                <DateTimePicker
                  value={tempDate}
                  mode={mode === 'datetime' ? 'date' : mode}
                  display="spinner"
                  onChange={handleChange}
                  minimumDate={minDate ? new Date(minDate) : undefined}
                  maximumDate={maxDate ? new Date(maxDate) : undefined}
                  locale="fr-FR"
                  style={styles.picker}
                  textColor={colors.textPrimary}
                  themeVariant="light"
                />
              </View>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.md,
  },
  label: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
  },
  inputDisabled: {
    opacity: 0.5,
  },
  inputText: {
    ...typography.body1,
    color: colors.textPrimary,
  },
  placeholder: {
    color: colors.textMuted,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContentWrapper: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headerButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  modalTitle: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  cancelText: {
    ...typography.body1,
    color: colors.error,
    fontWeight: '500',
  },
  confirmText: {
    ...typography.body1,
    color: colors.accent,
    fontWeight: '700',
  },
  pickerContainer: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.lg,
    paddingBottom: spacing.xl,
  },
  picker: {
    width: '100%',
    height: 220,
    backgroundColor: colors.surface,
  },
});

export default DatePicker;
